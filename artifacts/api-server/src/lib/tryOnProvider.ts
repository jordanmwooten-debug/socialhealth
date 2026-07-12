import { db, generationsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import sharp from "sharp";
import { generateComposite } from "@workspace/integrations-gemini-ai/image";
import { ObjectStorageService } from "./objectStorage";
import { fetchImageSafely, ProductImportError } from "./productImportAdapter";

/**
 * Real AI try-on provider using Gemini's multimodal image model. Composites
 * the user's reference photo with the garment's product photo into a single
 * photoreal image of the person wearing the item.
 *
 * Uses gemini-3-pro-image-preview ("nano banana pro") rather than the faster
 * flash-image model: in testing, flash-image frequently ignored the
 * reference photo entirely and just reproduced the retailer's own model
 * from the garment photo. The pro model reliably preserves the actual
 * customer's identity (face, hair, skin tone, background) as instructed.
 */
export const TRY_ON_PROVIDER_ID = "gemini-nanobanana-v1";

const objectStorageService = new ObjectStorageService();

/**
 * Bakes in EXIF orientation (auto-rotates pixels to match how the photo
 * displays) and strips the orientation tag. Gemini's image model reads raw
 * pixel data and ignores EXIF orientation metadata, so a photo taken in
 * portrait but stored with a rotate-90 EXIF flag would otherwise be handed
 * to the model sideways -- producing a sideways composite.
 */
async function normalizeOrientation(buffer: Buffer, mimeType: string): Promise<{ data: string; mimeType: string }> {
  const normalized = await sharp(buffer).rotate().toBuffer();
  return { data: normalized.toString("base64"), mimeType };
}

async function fetchImageAsBase64(url: string): Promise<{ data: string; mimeType: string }> {
  const { buffer, contentType } = await fetchImageSafely(url);
  return normalizeOrientation(buffer, contentType);
}

type ItemType = "garment" | "bag" | "accessory";

const BAG_KEYWORDS = [
  "bag",
  "handbag",
  "tote",
  "purse",
  "clutch",
  "backpack",
  "satchel",
  "crossbody",
  "duffel",
  "duffle",
  "briefcase",
  "pouch",
];

const ACCESSORY_KEYWORDS = [
  "sunglasses",
  "glasses",
  "eyewear",
  "hat",
  "cap",
  "beanie",
  "necklace",
  "bracelet",
  "earring",
  "ring",
  "belt",
  "scarf",
  "watch",
  "wallet",
  "jewelry",
  "jewellery",
  "headband",
  "hair clip",
  "gloves",
];

/**
 * Product pages rarely publish a clean, consistent category taxonomy, so
 * this leans on simple keyword matching over the category + product name
 * text rather than expecting a reliable structured category field.
 */
function classifyItemType(productName: string, category: string | null): ItemType {
  const haystack = `${category ?? ""} ${productName}`.toLowerCase();
  if (BAG_KEYWORDS.some((kw) => haystack.includes(kw))) {
    return "bag";
  }
  if (ACCESSORY_KEYWORDS.some((kw) => haystack.includes(kw))) {
    return "accessory";
  }
  return "garment";
}

const IDENTITY_PRESERVATION =
  "You are a virtual try-on image compositor. IMAGE 1 is a photo of a real customer — this is the " +
  "ONLY person who may appear in the output. IMAGE 2 is a retailer product photo of an item, which " +
  "may itself be shown on a different model — you must completely ignore and discard that model's " +
  "face, body, hair, skin tone, and pose. Do not use anything from image 2 except the item itself. ";

const OUTPUT_INSTRUCTIONS =
  "The output must clearly be the same individual as image 1, not the model from image 2. " +
  "Output only the final composited photo, no text.";

const COMPOSITE_PROMPTS: Record<ItemType, string> = {
  garment:
    IDENTITY_PRESERVATION +
    "\n\nTask: generate one new photorealistic image showing the exact person from image 1 — same face, " +
    "identity, hairstyle, skin tone, body shape, and pose — now dressed in the garment extracted from " +
    "image 2. Keep image 1's background and camera framing. Match the garment's cut, color, pattern, and " +
    "fabric drape from image 2 as closely as possible, adapted naturally to the person's body from image 1. " +
    OUTPUT_INSTRUCTIONS,
  bag:
    IDENTITY_PRESERVATION +
    "\n\nTask: generate one new photorealistic image showing the exact person from image 1 — same face, " +
    "identity, hairstyle, skin tone, body shape, pose, and outfit — now carrying the bag extracted from " +
    "image 2. Keep the person's existing clothing from image 1 completely unchanged. Position the bag " +
    "naturally the way it is designed to be carried (e.g. handheld, over the shoulder, or crossbody, " +
    "matching its strap/handle style from image 2), resting believably against the body with correct " +
    "scale, perspective, and shadows. Keep image 1's background and camera framing. Match the bag's " +
    "shape, color, material, and hardware from image 2 as closely as possible. " +
    OUTPUT_INSTRUCTIONS,
  accessory:
    IDENTITY_PRESERVATION +
    "\n\nTask: generate one new photorealistic image showing the exact person from image 1 — same face, " +
    "identity, hairstyle, skin tone, body shape, pose, and outfit — now wearing the accessory extracted " +
    "from image 2 (for example on the head, eyes, ears, neck, wrist, hand, or waist, whichever fits the " +
    "item). Keep the person's existing clothing from image 1 completely unchanged aside from the added " +
    "accessory. Keep image 1's background and camera framing. Match the accessory's shape, color, and " +
    "material from image 2 as closely as possible, fitted naturally and at correct scale on the person's " +
    "body. " +
    OUTPUT_INSTRUCTIONS,
};

/**
 * Turns a caught error into a short, human-readable reason to show the
 * customer alongside the "Try again" action. Falls back to a generic
 * message for unrecognized failure shapes rather than leaking raw
 * stack/library error text.
 */
function describeGenerationFailure(err: unknown): string {
  if (err instanceof ProductImportError) {
    return `We couldn't load the garment image: ${err.message}`;
  }
  if (err instanceof Error) {
    const message = err.message.toLowerCase();
    if (message.includes("timeout") || message.includes("timed out")) {
      return "The AI image generator took too long to respond. Please try again.";
    }
    if (message.includes("safety") || message.includes("blocked") || message.includes("policy")) {
      return "The AI generator declined to process this image pair. Try a different photo or product image.";
    }
    if (message.includes("rate limit") || message.includes("429")) {
      return "The AI generator is temporarily busy. Please try again in a moment.";
    }
  }
  return "The AI generator couldn't produce a result for this photo and product combination. Please try again, or use a clearer reference photo.";
}

export function runTryOnGeneration(
  generationId: number,
  referencePhotoObjectPath: string,
  garmentImageUrl: string,
  item: { productName: string; category: string | null },
): void {
  void (async () => {
    try {
      await db
        .update(generationsTable)
        .set({ status: "processing" })
        .where(eq(generationsTable.id, generationId));

      const [personImage, garmentImage] = await Promise.all([
        objectStorageService
          .downloadEntityBuffer(referencePhotoObjectPath)
          .then((r) => normalizeOrientation(r.buffer, r.contentType)),
        fetchImageAsBase64(garmentImageUrl),
      ]);

      const itemType = classifyItemType(item.productName, item.category);

      const result = await generateComposite(
        [
          { data: personImage.data, mimeType: personImage.mimeType },
          { data: garmentImage.data, mimeType: garmentImage.mimeType },
        ],
        COMPOSITE_PROMPTS[itemType],
        "gemini-3-pro-image-preview",
      );

      const generatedObjectPath = await objectStorageService.uploadEntityBuffer(
        Buffer.from(result.b64_json, "base64"),
        result.mimeType,
      );

      await db
        .update(generationsTable)
        .set({
          status: "completed",
          generatedImageUrl: generatedObjectPath,
        })
        .where(eq(generationsTable.id, generationId));
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error("Try-on generation failed", err);
      await db
        .update(generationsTable)
        .set({ status: "failed", errorMessage: describeGenerationFailure(err) })
        .where(eq(generationsTable.id, generationId));
    }
  })();
}
