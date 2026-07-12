import { Router, type IRouter } from "express";
import { and, desc, eq } from "drizzle-orm";
import { db, generationsTable, productsTable, referencePhotosTable } from "@workspace/db";
import {
  CreateGenerationBody,
  CreateGenerationResponse,
  GetGenerationParams,
  GetGenerationResponse,
  DeleteGenerationParams,
  RegenerateGenerationParams,
  RegenerateGenerationResponse,
  CancelGenerationParams,
  CancelGenerationResponse,
  SaveGenerationParams,
  SaveGenerationResponse,
  ListSavedLooksResponse,
} from "@workspace/api-zod";
import {
  DAILY_GENERATION_LIMIT,
  getGenerationsToday,
  getOrCreateProfile,
  recordGenerationUsage,
} from "../lib/profileService";
import { TRY_ON_PROVIDER_ID, runTryOnGeneration } from "../lib/tryOnProvider";

const router: IRouter = Router();

async function startGeneration(
  productId: number,
  imageUrl: string,
  referencePhotoId: number,
  quality: "preview" | "high",
) {
  const [product] = await db.select().from(productsTable).where(eq(productsTable.id, productId));
  if (!product) {
    return { error: "Product not found" as const };
  }

  const [referencePhoto] = await db
    .select()
    .from(referencePhotosTable)
    .where(eq(referencePhotosTable.id, referencePhotoId));
  if (!referencePhoto) {
    return { error: "Reference photo not found" as const };
  }

  const profile = await getOrCreateProfile();
  const generationsToday = await getGenerationsToday(profile.id);
  if (generationsToday >= DAILY_GENERATION_LIMIT) {
    return { limitReached: true as const };
  }

  const [generation] = await db
    .insert(generationsTable)
    .values({
      productId,
      referencePhotoId,
      originalImageUrl: imageUrl,
      providerId: TRY_ON_PROVIDER_ID,
      status: "queued",
      quality,
    })
    .returning();

  await recordGenerationUsage(profile.id);

  runTryOnGeneration(generation.id, referencePhoto.objectPath, imageUrl);

  return { generation };
}

router.post("/generations", async (req, res): Promise<void> => {
  const parsed = CreateGenerationBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { productId, imageUrl, referencePhotoId, quality = "preview" } = parsed.data;

  const [existing] = await db
    .select()
    .from(generationsTable)
    .where(
      and(
        eq(generationsTable.productId, productId),
        eq(generationsTable.originalImageUrl, imageUrl),
        eq(generationsTable.referencePhotoId, referencePhotoId),
        eq(generationsTable.quality, quality),
        eq(generationsTable.status, "completed"),
      ),
    )
    .orderBy(desc(generationsTable.createdAt))
    .limit(1);

  if (existing) {
    res.status(200).json(CreateGenerationResponse.parse({ ...existing, cached: true }));
    return;
  }

  const result = await startGeneration(productId, imageUrl, referencePhotoId, quality);
  if ("error" in result) {
    res.status(400).json({ error: result.error });
    return;
  }
  if ("limitReached" in result) {
    res.status(429).json({ error: "Daily generation limit reached", code: "limit_reached" });
    return;
  }

  res.status(201).json(CreateGenerationResponse.parse(result.generation));
});

router.get("/generations/:id", async (req, res): Promise<void> => {
  const params = GetGenerationParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [generation] = await db
    .select()
    .from(generationsTable)
    .where(eq(generationsTable.id, params.data.id));

  if (!generation) {
    res.status(404).json({ error: "Generation not found" });
    return;
  }

  res.json(GetGenerationResponse.parse(generation));
});

router.delete("/generations/:id", async (req, res): Promise<void> => {
  const params = DeleteGenerationParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [generation] = await db
    .delete(generationsTable)
    .where(eq(generationsTable.id, params.data.id))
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

  const [existing] = await db
    .select()
    .from(generationsTable)
    .where(eq(generationsTable.id, params.data.id));

  if (!existing) {
    res.status(404).json({ error: "Generation not found" });
    return;
  }

  if (!existing.referencePhotoId) {
    res.status(400).json({ error: "Original generation has no reference photo to regenerate from" });
    return;
  }

  const result = await startGeneration(
    existing.productId,
    existing.originalImageUrl,
    existing.referencePhotoId,
    existing.quality as "preview" | "high",
  );
  if ("error" in result) {
    res.status(404).json({ error: result.error });
    return;
  }
  if ("limitReached" in result) {
    res.status(429).json({ error: "Daily generation limit reached", code: "limit_reached" });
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

  const [existing] = await db
    .select()
    .from(generationsTable)
    .where(eq(generationsTable.id, params.data.id));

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

  res.json(CancelGenerationResponse.parse(updated));
});

router.post("/generations/:id/save", async (req, res): Promise<void> => {
  const params = SaveGenerationParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [updated] = await db
    .update(generationsTable)
    .set({ saved: true })
    .where(eq(generationsTable.id, params.data.id))
    .returning();

  if (!updated) {
    res.status(404).json({ error: "Generation not found" });
    return;
  }

  res.json(SaveGenerationResponse.parse(updated));
});

router.get("/looks", async (_req, res): Promise<void> => {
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
    .where(eq(generationsTable.saved, true))
    .orderBy(desc(generationsTable.createdAt));

  res.json(ListSavedLooksResponse.parse(rows));
});

router.delete("/looks", async (_req, res): Promise<void> => {
  await db.delete(generationsTable).where(eq(generationsTable.saved, true));
  res.sendStatus(204);
});

export default router;
