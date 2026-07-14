// Auto-detects likely column mappings from source headers to standard fields.
import type { ColumnMapping, StandardField } from "./types";
import { STANDARD_FIELDS } from "./types";

/** Candidate header keywords for each standard field, checked case-insensitively. */
const FIELD_KEYWORDS: Record<StandardField, string[]> = {
  postId: ["post id", "postid", "post_id", "id"],
  postDate: ["post date", "postdate", "date", "published", "created", "timestamp"],
  platform: ["platform", "network", "channel", "source"],
  caption: ["caption", "text", "copy", "message", "content text", "post text"],
  contentCategory: ["content category", "category"],
  contentPurpose: ["content purpose", "purpose", "goal"],
  postType: ["post type", "posttype", "type", "format", "media type"],
  likes: ["likes", "like count", "reactions_like"],
  comments: ["comments", "comment count"],
  shares: ["shares", "share count", "retweets", "reposts"],
  saves: ["saves", "save count", "bookmarks"],
  reactions: ["reactions", "reaction count", "total reactions", "total engagement"],
  reach: ["reach", "unique reach"],
  impressions: ["impressions", "views", "total impressions"],
  videoViews: ["video views", "videoviews", "video_views", "view count"],
  linkClicks: ["link clicks", "linkclicks", "clicks", "url clicks"],
  followers: ["followers", "follower count", "audience"],
};

function normalize(header: string): string {
  return header.trim().toLowerCase().replace(/[_-]/g, " ").replace(/\s+/g, " ");
}

/**
 * Automatically detects a best-guess mapping from standard fields to source headers.
 * Uses exact normalized matches first, then substring matches. Returns null for a field
 * when no source column is a plausible match -- the user maps those manually.
 */
export function autoDetectColumnMapping(headers: string[]): ColumnMapping {
  const normalizedHeaders = headers.map((h) => ({ original: h, normalized: normalize(h) }));
  const mapping: ColumnMapping = {};
  const usedHeaders = new Set<string>();

  for (const field of STANDARD_FIELDS) {
    const keywords = FIELD_KEYWORDS[field];

    // Pass 1: exact normalized match against a keyword.
    let match = normalizedHeaders.find(
      (h) => !usedHeaders.has(h.original) && keywords.includes(h.normalized),
    );

    // Pass 2: header contains a keyword as a whole word/phrase.
    if (!match) {
      match = normalizedHeaders.find(
        (h) =>
          !usedHeaders.has(h.original) &&
          keywords.some((kw) => h.normalized.includes(kw)),
      );
    }

    if (match) {
      mapping[field] = match.original;
      usedHeaders.add(match.original);
    } else {
      mapping[field] = null;
    }
  }

  return mapping;
}
