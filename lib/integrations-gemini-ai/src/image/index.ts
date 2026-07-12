import { Modality } from "@google/genai";
import { ai } from "../client";

export { ai } from "../client";

export interface InlineImage {
  /** Base64-encoded image bytes (no data: prefix). */
  data: string;
  mimeType: string;
}

interface ImagePart {
  inlineData?: { data?: string; mimeType?: string };
}

function extractImage(response: {
  candidates?: Array<{ content?: { parts?: ImagePart[] } }>;
}): { b64_json: string; mimeType: string } {
  const candidate = response.candidates?.[0];
  const imagePart = candidate?.content?.parts?.find((part) => part.inlineData);

  if (!imagePart?.inlineData?.data) {
    throw new Error("No image data in Gemini response");
  }

  return {
    b64_json: imagePart.inlineData.data,
    mimeType: imagePart.inlineData.mimeType || "image/png",
  };
}

/**
 * Generate an image from a text prompt only.
 */
export async function generateImage(
  prompt: string,
): Promise<{ b64_json: string; mimeType: string }> {
  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash-image",
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    config: {
      responseModalities: [Modality.TEXT, Modality.IMAGE],
    },
  });

  return extractImage(response);
}

/**
 * Composite one or more reference images together using a text instruction.
 * Used for virtual try-on: pass a photo of the person plus a photo of the
 * garment, with a prompt describing how to combine them.
 */
export async function generateComposite(
  images: InlineImage[],
  prompt: string,
  model: string = "gemini-2.5-flash-image",
): Promise<{ b64_json: string; mimeType: string }> {
  const response = await ai.models.generateContent({
    model,
    contents: [
      {
        role: "user",
        parts: [
          ...images.map((image) => ({
            inlineData: { data: image.data, mimeType: image.mimeType },
          })),
          { text: prompt },
        ],
      },
    ],
    config: {
      responseModalities: [Modality.TEXT, Modality.IMAGE],
    },
  });

  return extractImage(response);
}
