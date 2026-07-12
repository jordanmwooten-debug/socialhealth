import { Router, type IRouter } from "express";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { db, generationsTable, generationItemsTable, productsTable, referencePhotosTable } from "@workspace/db";
import {
  CreateGenerationBody,
  CreateGenerationResponse,
  GetGenerationParams,
  GetGenerationResponse,
  DeleteGenerationParams,
  RegenerateGenerationParams,
  RegenerateGenerationBody,
  RegenerateGenerationResponse,
  CancelGenerationParams,
  CancelGenerationResponse,
  SaveGenerationParams,
  SaveGenerationResponse,
  ListSavedLooksResponse,
  ListGenerationsResponse,
} from "@workspace/api-zod";
import { getOrCreateActiveProfile, getActiveProfileId, recordGenerationUsage } from "../lib/profileService";
import { TRY_ON_PROVIDER_ID, runTryOnGeneration } from "../lib/tryOnProvider";
import { requireAuth } from "../middlewares/requireAuth";

const router: IRouter = Router();

router.use(requireAuth);

type ItemInput = { productId: number; imageUrl: string };

/** Loads generation items + their product info, ordered by position, for one or more generations. */
async function loadItemsByGenerationId(generationIds: number[]) {
  if (generationIds.length === 0) return new Map<number, ReturnType<typeof toItemSummary>[]>();

  const rows = await db
    .select({
      generationId: generationItemsTable.generationId,
      productId: generationItemsTable.productId,
      imageUrl: generationItemsTable.imageUrl,
      productName: productsTable.productName,
      retailerName: productsTable.retailerName,
      canonicalUrl: productsTable.canonicalUrl,
    })
    .from(generationItemsTable)
    .innerJoin(productsTable, eq(generationItemsTable.productId, productsTable.id))
    .where(inArray(generationItemsTable.generationId, generationIds))
    .orderBy(asc(generationItemsTable.position), asc(generationItemsTable.id));

  const byGeneration = new Map<number, ReturnType<typeof toItemSummary>[]>();
  for (const row of rows) {
    const list = byGeneration.get(row.generationId) ?? [];
    list.push(toItemSummary(row));
    byGeneration.set(row.generationId, list);
  }
  return byGeneration;
}

function toItemSummary(row: {
  productId: number;
  imageUrl: string;
  productName: string;
  retailerName: string;
  canonicalUrl: string;
}) {
  return {
    productId: row.productId,
    imageUrl: row.imageUrl,
    productName: row.productName,
    retailerName: row.retailerName,
    canonicalUrl: row.canonicalUrl,
  };
}

async function withItems<T extends { id: number }>(generation: T) {
  const items = await loadItemsByGenerationId([generation.id]);
  return { ...generation, items: items.get(generation.id) ?? [] };
}

async function withItemsMany<T extends { id: number }>(generations: T[]) {
  const itemsByGeneration = await loadItemsByGenerationId(generations.map((g) => g.id));
  return generations.map((g) => ({ ...g, items: itemsByGeneration.get(g.id) ?? [] }));
}

async function startGeneration(
  profileId: number,
  items: ItemInput[],
  referencePhotoId: number,
  quality: "preview" | "high",
) {
  const productIds = items.map((i) => i.productId);
  const products = await db.select().from(productsTable).where(inArray(productsTable.id, productIds));
  const productsById = new Map(products.map((p) => [p.id, p]));
  for (const item of items) {
    if (!productsById.has(item.productId)) {
      return { error: "Product not found" as const };
    }
  }

  const [referencePhoto] = await db
    .select()
    .from(referencePhotosTable)
    .where(and(eq(referencePhotosTable.id, referencePhotoId), eq(referencePhotosTable.profileId, profileId)));
  if (!referencePhoto) {
    return { error: "Reference photo not found" as const };
  }

  const primary = items[0];

  const [generation] = await db
    .insert(generationsTable)
    .values({
      profileId,
      productId: primary.productId,
      referencePhotoId,
      originalImageUrl: primary.imageUrl,
      providerId: TRY_ON_PROVIDER_ID,
      status: "queued",
      errorMessage: null,
      quality,
    })
    .returning();

  await db.insert(generationItemsTable).values(
    items.map((item, position) => ({
      generationId: generation.id,
      productId: item.productId,
      imageUrl: item.imageUrl,
      position,
    })),
  );

  await recordGenerationUsage(profileId);

  runTryOnGeneration(
    generation.id,
    referencePhoto.objectPath,
    items.map((item) => {
      const product = productsById.get(item.productId)!;
      return { imageUrl: item.imageUrl, productName: product.productName, category: product.category };
    }),
  );

  return { generation: await withItems(generation) };
}

/**
 * Finds a completed generation for the same profile/reference photo/quality
 * whose item set (product + image pairs) exactly matches the requested
 * items, ignoring order. Used to serve a cached result instead of
 * re-running the AI provider for an identical request.
 */
async function findMatchingCompletedGeneration(profileId: number, referencePhotoId: number, quality: string, items: ItemInput[]) {
  const candidates = await db
    .select()
    .from(generationsTable)
    .where(
      and(
        eq(generationsTable.profileId, profileId),
        eq(generationsTable.referencePhotoId, referencePhotoId),
        eq(generationsTable.quality, quality),
        eq(generationsTable.status, "completed"),
      ),
    )
    .orderBy(desc(generationsTable.createdAt));

  if (candidates.length === 0) return undefined;

  const requestedKey = items
    .map((i) => `${i.productId}::${i.imageUrl}`)
    .sort()
    .join("|");

  const itemsByGeneration = await loadItemsByGenerationId(candidates.map((c) => c.id));

  for (const candidate of candidates) {
    const candidateItems = itemsByGeneration.get(candidate.id) ?? [];
    if (candidateItems.length !== items.length) continue;
    const candidateKey = candidateItems
      .map((i) => `${i.productId}::${i.imageUrl}`)
      .sort()
      .join("|");
    if (candidateKey === requestedKey) {
      return { ...candidate, items: candidateItems };
    }
  }
  return undefined;
}

router.post("/generations", async (req, res): Promise<void> => {
  const parsed = CreateGenerationBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const profile = await getOrCreateActiveProfile(req.userId!);
  const { items, referencePhotoId, quality = "preview" } = parsed.data;

  const existing = await findMatchingCompletedGeneration(profile.id, referencePhotoId, quality, items);
  if (existing) {
    res.status(200).json(CreateGenerationResponse.parse({ ...existing, cached: true }));
    return;
  }

  const result = await startGeneration(profile.id, items, referencePhotoId, quality);
  if ("error" in result) {
    res.status(400).json({ error: result.error });
    return;
  }

  res.status(201).json(CreateGenerationResponse.parse(result.generation));
});

router.get("/generations", async (req, res): Promise<void> => {
  const activeProfileId = await getActiveProfileId(req.userId!);

  const rows = await db
    .select({
      id: generationsTable.id,
      productId: generationsTable.productId,
      originalImageUrl: generationsTable.originalImageUrl,
      generatedImageUrl: generationsTable.generatedImageUrl,
      status: generationsTable.status,
      errorMessage: generationsTable.errorMessage,
      saved: generationsTable.saved,
      quality: generationsTable.quality,
      createdAt: generationsTable.createdAt,
      productName: productsTable.productName,
      retailerName: productsTable.retailerName,
      canonicalUrl: productsTable.canonicalUrl,
    })
    .from(generationsTable)
    .innerJoin(productsTable, eq(generationsTable.productId, productsTable.id))
    .where(eq(generationsTable.profileId, activeProfileId))
    .orderBy(desc(generationsTable.createdAt));

  res.json(ListGenerationsResponse.parse(await withItemsMany(rows)));
});

router.get("/generations/:id", async (req, res): Promise<void> => {
  const params = GetGenerationParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const activeProfileId = await getActiveProfileId(req.userId!);

  const [generation] = await db
    .select()
    .from(generationsTable)
    .where(and(eq(generationsTable.id, params.data.id), eq(generationsTable.profileId, activeProfileId)));

  if (!generation) {
    res.status(404).json({ error: "Generation not found" });
    return;
  }

  res.json(GetGenerationResponse.parse(await withItems(generation)));
});

router.delete("/generations/:id", async (req, res): Promise<void> => {
  const params = DeleteGenerationParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const activeProfileId = await getActiveProfileId(req.userId!);

  const [generation] = await db
    .delete(generationsTable)
    .where(and(eq(generationsTable.id, params.data.id), eq(generationsTable.profileId, activeProfileId)))
    .returning();

  if (!generation) {
    res.status(404).json({ error: "Generation not found" });
    return;
  }

  res.sendStatus(204);
});

router.post("/generations/:id/regenerate", async (req, res): Promise<void> => {
  const params = RegenerateGenerationParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const body = RegenerateGenerationBody.safeParse(req.body ?? {});
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  const activeProfileId = await getActiveProfileId(req.userId!);

  const [existing] = await db
    .select()
    .from(generationsTable)
    .where(and(eq(generationsTable.id, params.data.id), eq(generationsTable.profileId, activeProfileId)));

  if (!existing) {
    res.status(404).json({ error: "Generation not found" });
    return;
  }

  const referencePhotoId = body.data.referencePhotoId ?? existing.referencePhotoId;
  if (!referencePhotoId) {
    res.status(400).json({ error: "Original generation has no reference photo to regenerate from" });
    return;
  }

  const existingItems = (await loadItemsByGenerationId([existing.id])).get(existing.id) ?? [];
  const items: ItemInput[] =
    existingItems.length > 0
      ? existingItems.map((i) => ({ productId: i.productId, imageUrl: i.imageUrl }))
      : [{ productId: existing.productId, imageUrl: existing.originalImageUrl }];

  const result = await startGeneration(
    activeProfileId,
    items,
    referencePhotoId,
    existing.quality as "preview" | "high",
  );
  if ("error" in result) {
    res.status(404).json({ error: result.error });
    return;
  }

  res.status(201).json(RegenerateGenerationResponse.parse(result.generation));
});

router.post("/generations/:id/cancel", async (req, res): Promise<void> => {
  const params = CancelGenerationParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const activeProfileId = await getActiveProfileId(req.userId!);

  const [existing] = await db
    .select()
    .from(generationsTable)
    .where(and(eq(generationsTable.id, params.data.id), eq(generationsTable.profileId, activeProfileId)));

  if (!existing) {
    res.status(404).json({ error: "Generation not found" });
    return;
  }

  const [updated] = await db
    .update(generationsTable)
    .set({
      status: existing.status === "queued" || existing.status === "processing" ? "cancelled" : existing.status,
    })
    .where(eq(generationsTable.id, params.data.id))
    .returning();

  res.json(CancelGenerationResponse.parse(await withItems(updated)));
});

router.post("/generations/:id/save", async (req, res): Promise<void> => {
  const params = SaveGenerationParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const activeProfileId = await getActiveProfileId(req.userId!);

  const [updated] = await db
    .update(generationsTable)
    .set({ saved: true })
    .where(and(eq(generationsTable.id, params.data.id), eq(generationsTable.profileId, activeProfileId)))
    .returning();

  if (!updated) {
    res.status(404).json({ error: "Generation not found" });
    return;
  }

  res.json(SaveGenerationResponse.parse(await withItems(updated)));
});

router.get("/looks", async (req, res): Promise<void> => {
  const activeProfileId = await getActiveProfileId(req.userId!);

  const rows = await db
    .select({
      id: generationsTable.id,
      productId: generationsTable.productId,
      originalImageUrl: generationsTable.originalImageUrl,
      generatedImageUrl: generationsTable.generatedImageUrl,
      createdAt: generationsTable.createdAt,
      productName: productsTable.productName,
      retailerName: productsTable.retailerName,
      canonicalUrl: productsTable.canonicalUrl,
    })
    .from(generationsTable)
    .innerJoin(productsTable, eq(generationsTable.productId, productsTable.id))
    .where(and(eq(generationsTable.saved, true), eq(generationsTable.profileId, activeProfileId)))
    .orderBy(desc(generationsTable.createdAt));

  res.json(ListSavedLooksResponse.parse(await withItemsMany(rows)));
});

router.delete("/looks", async (req, res): Promise<void> => {
  const activeProfileId = await getActiveProfileId(req.userId!);
  await db
    .delete(generationsTable)
    .where(and(eq(generationsTable.saved, true), eq(generationsTable.profileId, activeProfileId)));
  res.sendStatus(204);
});

export default router;
