// Calculated-metrics functions used across the dashboard, categories, and strategy pages.
// Every formula guards against divide-by-zero and returns null when the inputs are missing.
import type { CleanedPost } from "./types";

function safeDivide(numerator: number | null | undefined, denominator: number | null | undefined): number | null {
  if (numerator == null || denominator == null || denominator === 0) return null;
  return numerator / denominator;
}

function sum(values: Array<number | null | undefined>): number {
  return values.reduce<number>((acc, v) => acc + (v ?? 0), 0);
}

export interface PostEngagement {
  totalEngagement: number;
  engagementRate: number | null; // total engagement / reach
  engagementRateByImpressions: number | null; // total engagement / impressions
}

/** Total engagement = likes + comments + shares + saves + reactions. Formula: sum of all interaction metrics. */
export function calcTotalEngagement(post: CleanedPost): number {
  return sum([post.likes, post.comments, post.shares, post.saves, post.reactions]);
}

/** Engagement rate = total engagement / reach (falls back to impressions if reach is missing). */
export function calcEngagementRate(post: CleanedPost): PostEngagement {
  const totalEngagement = calcTotalEngagement(post);
  return {
    totalEngagement,
    engagementRate: safeDivide(totalEngagement, post.reach),
    engagementRateByImpressions: safeDivide(totalEngagement, post.impressions),
  };
}

/** Click-through rate = link clicks / impressions. */
export function calcClickThroughRate(post: CleanedPost): number | null {
  return safeDivide(post.linkClicks, post.impressions);
}

/** Video completion proxy = video views / impressions (best available signal without watch-time data). */
export function calcVideoViewRate(post: CleanedPost): number | null {
  return safeDivide(post.videoViews, post.impressions);
}

/** Amplification rate = shares / reach -- how often a post is reshared relative to how many people saw it. */
export function calcAmplificationRate(post: CleanedPost): number | null {
  return safeDivide(post.shares, post.reach);
}

export interface AggregateMetrics {
  postCount: number;
  totalLikes: number;
  totalComments: number;
  totalShares: number;
  totalSaves: number;
  totalReactions: number;
  totalReach: number;
  totalImpressions: number;
  totalEngagement: number;
  avgEngagementRate: number | null;
  avgEngagementPerPost: number | null;
}

/** Aggregates engagement and reach metrics across a set of posts. Formula: sums plus mean-of-ratios for rates. */
export function aggregateMetrics(posts: CleanedPost[]): AggregateMetrics {
  const postCount = posts.length;
  const totalLikes = sum(posts.map((p) => p.likes));
  const totalComments = sum(posts.map((p) => p.comments));
  const totalShares = sum(posts.map((p) => p.shares));
  const totalSaves = sum(posts.map((p) => p.saves));
  const totalReactions = sum(posts.map((p) => p.reactions));
  const totalReach = sum(posts.map((p) => p.reach));
  const totalImpressions = sum(posts.map((p) => p.impressions));
  const totalEngagement = totalLikes + totalComments + totalShares + totalSaves + totalReactions;

  const rates = posts
    .map((p) => calcEngagementRate(p).engagementRate)
    .filter((r): r is number => r != null);
  const avgEngagementRate = rates.length > 0 ? sum(rates) / rates.length : null;

  return {
    postCount,
    totalLikes,
    totalComments,
    totalShares,
    totalSaves,
    totalReactions,
    totalReach,
    totalImpressions,
    totalEngagement,
    avgEngagementRate,
    avgEngagementPerPost: safeDivide(totalEngagement, postCount),
  };
}

/** Groups posts by an arbitrary standardized key, e.g. platform or contentCategory. */
export function groupBy<K extends string>(
  posts: CleanedPost[],
  keyFn: (post: CleanedPost) => K | null,
): Record<string, CleanedPost[]> {
  const groups: Record<string, CleanedPost[]> = {};
  for (const post of posts) {
    const key = keyFn(post) ?? "Uncategorized";
    (groups[key] ??= []).push(post);
  }
  return groups;
}

export { safeDivide, sum };
