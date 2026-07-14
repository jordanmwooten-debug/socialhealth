// Helpers for the AI auto-classification flow on the Content Categories page:
// batching uncategorized posts for the classify-captions endpoint (which caps
// at 50 captions per call) and merging results back with the source posts.
import type { CleanedPost } from "./types";
import type { CaptionClassificationResult } from "@workspace/api-client-react";
import { getMinConfidenceThreshold } from "./settings";

// Seed list used only when the dataset has no content categories at all yet --
// the AI is told to prefer these but may propose a better-fitting category
// name instead (per the endpoint's own behavior), which is how a category
// system gets "proposed" for a completely uncategorized dataset.
export const STARTER_CATEGORIES = [
  "Promotional",
  "Educational",
  "Behind the Scenes",
  "User Generated Content",
  "Announcement",
  "Entertainment",
  "Community Engagement",
];

export const MAX_CAPTIONS_PER_BATCH = 50;

/** A post identifier stable enough to round-trip through the classification API. */
export function classificationId(post: CleanedPost): string {
  return String(post.sourceRowIndex);
}

export interface ClassifiableSplit {
  classifiable: CleanedPost[]; // uncategorized posts with a caption to classify
  skippedNoCaption: CleanedPost[]; // uncategorized posts with no caption text -- can't be classified
}

export function splitUncategorizedPosts(posts: CleanedPost[]): ClassifiableSplit {
  const uncategorized = posts.filter((p) => !p.contentCategory);
  return {
    classifiable: uncategorized.filter((p) => !!p.caption && p.caption.trim().length > 0),
    skippedNoCaption: uncategorized.filter((p) => !p.caption || p.caption.trim().length === 0),
  };
}

export function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

export interface ClassificationSuggestion {
  id: string;
  sourceRowIndex: number;
  post: CleanedPost;
  category: string;
  secondaryCategory: string | null;
  categoryConfidence: number;
  purpose: string | null;
  purposeConfidence: number | null;
  explanation: string;
}

/** Joins classify-captions API results back to their source posts by id. */
export function mergeClassificationResults(
  posts: CleanedPost[],
  results: CaptionClassificationResult[],
): ClassificationSuggestion[] {
  const byId = new Map(posts.map((p) => [classificationId(p), p]));
  const suggestions: ClassificationSuggestion[] = [];
  for (const result of results) {
    const post = byId.get(result.id);
    if (!post) continue;
    suggestions.push({
      id: result.id,
      sourceRowIndex: post.sourceRowIndex,
      post,
      category: result.category,
      secondaryCategory: result.secondaryCategory ?? null,
      categoryConfidence: result.categoryConfidence,
      purpose: result.purpose ?? null,
      purposeConfidence: result.purposeConfidence ?? null,
      explanation: result.explanation,
    });
  }
  return suggestions;
}

/** Default shown until the user changes it in Settings ("minimum confidence threshold for automatic classification"). */
export const DEFAULT_HIGH_CONFIDENCE_THRESHOLD = 0.8;

/** Reads the current threshold from Settings (falls back to the default). */
export function getHighConfidenceThreshold(): number {
  return getMinConfidenceThreshold();
}

export function confidenceLabel(confidence: number, threshold = getHighConfidenceThreshold()): "high" | "medium" | "low" {
  if (confidence >= threshold) return "high";
  if (confidence >= 0.5) return "medium";
  return "low";
}
