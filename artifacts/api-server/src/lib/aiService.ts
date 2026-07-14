import { Type, type Schema } from "@google/genai";
import { ai } from "@workspace/integrations-gemini-ai";
import { logger } from "./logger";

/**
 * Thrown when Gemini is unreachable, misconfigured, or returns output we
 * cannot parse after retrying. Routes should catch this and respond with a
 * friendly, retry-able 503 rather than crashing.
 */
export class AiServiceError extends Error {
  constructor(message: string, readonly cause?: unknown) {
    super(message);
    this.name = "AiServiceError";
  }
}

const AI_MODEL = "gemini-2.5-flash";

/** Tiny in-memory cache so repeated, identical AI requests (e.g. re-opening a
 * report the user already generated this session) don't re-bill Gemini. Not
 * a durable cache — it resets on server restart, which is fine for this use
 * case since inputs are cheap to recompute client-side. */
const responseCache = new Map<string, { expiresAt: number; value: unknown }>();
const CACHE_TTL_MS = 10 * 60 * 1000;

function cacheKey(namespace: string, payload: unknown): string {
  return `${namespace}:${JSON.stringify(payload)}`;
}

export function getCached<T>(namespace: string, payload: unknown): T | undefined {
  const key = cacheKey(namespace, payload);
  const entry = responseCache.get(key);
  if (!entry) return undefined;
  if (entry.expiresAt < Date.now()) {
    responseCache.delete(key);
    return undefined;
  }
  return entry.value as T;
}

export function setCached(namespace: string, payload: unknown, value: unknown): void {
  const key = cacheKey(namespace, payload);
  responseCache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, value });
}

interface GenerateStructuredOptions<T> {
  /** Short label used for logging (e.g. "classifyCaptions"). */
  operation: string;
  systemInstruction: string;
  prompt: string;
  /** Gemini structured-output schema describing the expected JSON shape. */
  responseSchema: Schema;
  /** Validates (and coerces) the parsed JSON into the final shape. */
  parse: (raw: unknown) => T;
}

/**
 * Calls Gemini asking for JSON that matches `responseSchema`, then validates
 * it with `parse`. Retries once on a malformed/invalid response before
 * giving up. Never throws a raw Gemini/SDK error — always wraps failures in
 * `AiServiceError` so callers can return a consistent, friendly error.
 */
export async function generateStructured<T>(options: GenerateStructuredOptions<T>): Promise<T> {
  const { operation, systemInstruction, prompt, responseSchema, parse } = options;

  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: AI_MODEL,
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        config: {
          systemInstruction,
          responseMimeType: "application/json",
          responseSchema,
          maxOutputTokens: 8192,
        },
      });

      const text = response.text;
      if (!text) {
        throw new Error("Empty response from Gemini");
      }

      const raw = JSON.parse(text);
      return parse(raw);
    } catch (error) {
      lastError = error;
      logger.warn(
        { operation, attempt, error: error instanceof Error ? error.message : error },
        "AI generation attempt failed",
      );
    }
  }

  throw new AiServiceError(
    "The AI service is temporarily unavailable. Please try again in a moment.",
    lastError,
  );
}

/**
 * Cheap, non-billed check of whether the Gemini integration is configured.
 * Does not call the model -- it only verifies the credentials this server
 * would use to reach Gemini are present, so the Settings page can show an
 * "AI service status" indicator without spending a generation request.
 */
export function getAiStatus(): { configured: boolean; message: string } {
  const hasKey = !!process.env.AI_INTEGRATIONS_GEMINI_API_KEY;
  const hasBaseUrl = !!process.env.AI_INTEGRATIONS_GEMINI_BASE_URL;
  if (hasKey && hasBaseUrl) {
    return { configured: true, message: "Gemini AI integration is configured." };
  }
  return {
    configured: false,
    message: "Gemini AI integration is not configured. AI-powered features will be unavailable.",
  };
}

export { Type };
export type { Schema };
