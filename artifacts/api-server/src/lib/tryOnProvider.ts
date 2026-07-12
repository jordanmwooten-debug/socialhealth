import { db, generationsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { generateComposite } from "@workspace/integrations-gemini-ai/image";
import { ObjectStorageService } from "./objectStorage";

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

async function fetchImageAsBase64(url: string): Promise<{ data: string; mimeType: string }> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch image at ${url}: ${response.status}`);
  }
  const mimeType = response.headers.get("content-type") || "image/jpeg";
  const arrayBuffer = await response.arrayBuffer();
  return { data: Buffer.from(arrayBuffer).toString("base64"), mimeType };
}

const COMPOSITE_PROMPT =
  "You are a virtual try-on image compositor. IMAGE 1 is a photo of a real customer — this is the " +
  "ONLY person who may appear in the output. IMAGE 2 is a retailer product photo of a garment, which " +
  "may itself be shown on a different model — you must completely ignore and discard that model's " +
  "face, body, hair, skin tone, and pose. Do not use anything from image 2 except the garment itself. " +
  "\n\nTask: generate one new photorealistic image showing the exact person from image 1 — same face, " +
  "identity, hairstyle, skin tone, body shape, and pose — now dressed in the garment extracted from " +
  "image 2. Keep image 1's background and camera framing. Match the garment's cut, color, pattern, and " +
  "fabric drape from image 2 as closely as possible, adapted naturally to the person's body from image 1. " +
  "The output must clearly be the same individual as image 1, not the model from image 2. " +
  "Output only the final composited photo, no text.";

export function runTryOnGeneration(
  generationId: number,
  referencePhotoObjectPath: string,
  garmentImageUrl: string,
): void {
  void (async () => {
    try {
      await db
        .update(generationsTable)
        .set({ status: "processing" })
        .where(eq(generationsTable.id, generationId));

      const [personImage, garmentImage] = await Promise.all([
        objectStorageService.downloadEntityBuffer(referencePhotoObjectPath).then((r) => ({
          data: r.buffer.toString("base64"),
          mimeType: r.contentType,
        })),
        fetchImageAsBase64(garmentImageUrl),
      ]);

      const result = await generateComposite(
        [
          { data: personImage.data, mimeType: personImage.mimeType },
          { data: garmentImage.data, mimeType: garmentImage.mimeType },
        ],
        COMPOSITE_PROMPT,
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
        .set({ status: "failed" })
        .where(eq(generationsTable.id, generationId));
    }
  })();
}
