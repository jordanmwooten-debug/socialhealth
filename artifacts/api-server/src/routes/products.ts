import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, productsTable } from "@workspace/db";
import {
  ImportProductBody,
  ImportProductResponse,
  CreateManualProductBody,
  CreateManualProductResponse,
  GetProductParams,
  GetProductResponse,
} from "@workspace/api-zod";
import { importProduct, fetchImageSafely, ProductImportError } from "../lib/productImportAdapter";
import { requireAuth } from "../middlewares/requireAuth";

const router: IRouter = Router();

router.use(requireAuth);

router.post("/products/import", async (req, res): Promise<void> => {
  const parsed = ImportProductBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  let extracted;
  try {
    extracted = await importProduct(parsed.data.url);
  } catch (error) {
    if (error instanceof ProductImportError) {
      req.log.warn({ err: error }, "Product import failed");
      res.status(422).json({ error: error.message, code: "extraction_failed" });
      return;
    }
    req.log.error({ err: error }, "Unexpected product import error");
    res.status(422).json({ error: "Could not import this product", code: "extraction_failed" });
    return;
  }

  const [product] = await db
    .insert(productsTable)
    .values({ ...extracted, source: "auto" })
    .returning();

  res.status(200).json(ImportProductResponse.parse(product));
});

router.post("/products/manual", async (req, res): Promise<void> => {
  const parsed = CreateManualProductBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  try {
    await fetchImageSafely(parsed.data.imageUrl);
  } catch (error) {
    if (error instanceof ProductImportError) {
      req.log.warn({ err: error }, "Manual product image validation failed");
      res.status(422).json({ error: error.message, code: "invalid_image_url" });
      return;
    }
    req.log.error({ err: error }, "Unexpected manual product image validation error");
    res.status(422).json({ error: "Could not load that image URL", code: "invalid_image_url" });
    return;
  }

  const [product] = await db
    .insert(productsTable)
    .values({
      retailerId: "manual",
      retailerName: parsed.data.retailerName,
      productExternalId: null,
      productName: parsed.data.productName,
      canonicalUrl: parsed.data.canonicalUrl ?? "",
      price: null,
      currency: null,
      category: null,
      selectedColor: null,
      description: null,
      imageUrls: [parsed.data.imageUrl],
      source: "manual",
    })
    .returning();

  res.status(201).json(CreateManualProductResponse.parse(product));
});

router.get("/products/:id", async (req, res): Promise<void> => {
  const params = GetProductParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [product] = await db
    .select()
    .from(productsTable)
    .where(eq(productsTable.id, params.data.id));

  if (!product) {
    res.status(404).json({ error: "Product not found" });
    return;
  }

  res.json(GetProductResponse.parse(product));
});

export default router;
