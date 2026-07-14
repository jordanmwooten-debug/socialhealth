// Dashboard-specific derived data: filtering, grouping, time-series bucketing, and ranking.
// Every function here is defensive about missing fields -- callers use the returned
// `available` flags to decide whether to render a chart/card or an empty state.
import type { CleanedPost } from "./types";
import { aggregateMetrics, calcEngagementRate, calcTotalEngagement, safeDivide, sum } from "./metrics";

export interface DashboardFilters {
  dateFrom: string | null; // ISO yyyy-MM-dd, inclusive
  dateTo: string | null; // ISO yyyy-MM-dd, inclusive
  platform: string; // "all" or a specific platform
  contentCategory: string;
  contentPurpose: string;
  postType: string;
}

export const DEFAULT_FILTERS: DashboardFilters = {
  dateFrom: null,
  dateTo: null,
  platform: "all",
  contentCategory: "all",
  contentPurpose: "all",
  postType: "all",
};

export interface FilterOptions {
  platforms: string[];
  contentCategories: string[];
  contentPurposes: string[];
  postTypes: string[];
  minDate: string | null;
  maxDate: string | null;
}

function uniqueSorted(values: Array<string | null>): string[] {
  return Array.from(new Set(values.filter((v): v is string => !!v))).sort((a, b) => a.localeCompare(b));
}

export function getFilterOptions(posts: CleanedPost[]): FilterOptions {
  const dates = posts.map((p) => p.postDate).filter((d): d is string => !!d).sort();
  return {
    platforms: uniqueSorted(posts.map((p) => p.platform)),
    contentCategories: uniqueSorted(posts.map((p) => p.contentCategory)),
    contentPurposes: uniqueSorted(posts.map((p) => p.contentPurpose)),
    postTypes: uniqueSorted(posts.map((p) => p.postType)),
    minDate: dates[0] ?? null,
    maxDate: dates[dates.length - 1] ?? null,
  };
}

export function applyFilters(posts: CleanedPost[], filters: DashboardFilters): CleanedPost[] {
  return posts.filter((post) => {
    if (filters.dateFrom && (!post.postDate || post.postDate < filters.dateFrom)) return false;
    if (filters.dateTo && (!post.postDate || post.postDate > filters.dateTo)) return false;
    if (filters.platform !== "all" && post.platform !== filters.platform) return false;
    if (filters.contentCategory !== "all" && post.contentCategory !== filters.contentCategory) return false;
    if (filters.contentPurpose !== "all" && post.contentPurpose !== filters.contentPurpose) return false;
    if (filters.postType !== "all" && post.postType !== filters.postType) return false;
    return true;
  });
}

export function hasActiveFilters(filters: DashboardFilters): boolean {
  return (
    filters.dateFrom !== null ||
    filters.dateTo !== null ||
    filters.platform !== "all" ||
    filters.contentCategory !== "all" ||
    filters.contentPurpose !== "all" ||
    filters.postType !== "all"
  );
}

// ---------------------------------------------------------------------------
// Ranking
// ---------------------------------------------------------------------------

export type RankingBasis =
  | "totalEngagement"
  | "engagementRate"
  | "reach"
  | "impressions"
  | "shares"
  | "comments"
  | "saves"
  | "videoViews";

export const RANKING_OPTIONS: Array<{ value: RankingBasis; label: string }> = [
  { value: "totalEngagement", label: "Total engagement" },
  { value: "engagementRate", label: "Engagement rate" },
  { value: "reach", label: "Reach" },
  { value: "impressions", label: "Impressions" },
  { value: "shares", label: "Shares" },
  { value: "comments", label: "Comments" },
  { value: "saves", label: "Saves" },
  { value: "videoViews", label: "Video views" },
];

export function getRankingValue(post: CleanedPost, basis: RankingBasis): number | null {
  switch (basis) {
    case "totalEngagement":
      return calcTotalEngagement(post);
    case "engagementRate":
      return calcEngagementRate(post).engagementRate;
    case "reach":
      return post.reach;
    case "impressions":
      return post.impressions;
    case "shares":
      return post.shares;
    case "comments":
      return post.comments;
    case "saves":
      return post.saves;
    case "videoViews":
      return post.videoViews;
  }
}

export interface RankedPost {
  post: CleanedPost;
  value: number;
}

/** Ranks posts by the given basis, dropping posts where that metric is unavailable. */
export function rankPosts(
  posts: CleanedPost[],
  basis: RankingBasis,
  direction: "desc" | "asc",
  limit: number,
): RankedPost[] {
  const ranked = posts
    .map((post) => ({ post, value: getRankingValue(post, basis) }))
    .filter((r): r is RankedPost => r.value != null)
    .sort((a, b) => (direction === "desc" ? b.value - a.value : a.value - b.value));
  return ranked.slice(0, limit);
}

// ---------------------------------------------------------------------------
// Top-level dashboard metric cards
// ---------------------------------------------------------------------------

export interface BestGroup {
  name: string;
  avgEngagementRate: number | null;
  totalEngagement: number;
  postCount: number;
}

/** Picks the best-performing group by average engagement rate, falling back to avg engagement per post. */
function pickBestGroup(posts: CleanedPost[], keyFn: (p: CleanedPost) => string | null): BestGroup | null {
  const groups = new Map<string, CleanedPost[]>();
  for (const post of posts) {
    const key = keyFn(post);
    if (!key) continue;
    (groups.get(key) ?? groups.set(key, []).get(key)!).push(post);
  }
  if (groups.size === 0) return null;

  const summaries: BestGroup[] = Array.from(groups.entries()).map(([name, groupPosts]) => {
    const agg = aggregateMetrics(groupPosts);
    return {
      name,
      avgEngagementRate: agg.avgEngagementRate,
      totalEngagement: agg.totalEngagement,
      postCount: agg.postCount,
    };
  });

  const withRate = summaries.filter((s) => s.avgEngagementRate != null);
  const pool = withRate.length > 0 ? withRate : summaries;
  const rankFn = withRate.length > 0
    ? (s: BestGroup) => s.avgEngagementRate ?? 0
    : (s: BestGroup) => safeDivide(s.totalEngagement, s.postCount) ?? 0;

  return pool.reduce((best, current) => (rankFn(current) > rankFn(best) ? current : best), pool[0]!);
}

export interface DashboardMetrics {
  postCount: number;
  totalEngagement: number;
  avgEngagementPerPost: number | null;
  avgEngagementRate: number | null;
  totalReach: number;
  totalImpressions: number;
  hasReachData: boolean;
  hasImpressionsData: boolean;
  bestPlatform: BestGroup | null;
  bestCategory: BestGroup | null;
}

export function computeDashboardMetrics(posts: CleanedPost[]): DashboardMetrics {
  const agg = aggregateMetrics(posts);
  return {
    postCount: agg.postCount,
    totalEngagement: agg.totalEngagement,
    avgEngagementPerPost: agg.avgEngagementPerPost,
    avgEngagementRate: agg.avgEngagementRate,
    totalReach: agg.totalReach,
    totalImpressions: agg.totalImpressions,
    hasReachData: posts.some((p) => p.reach != null),
    hasImpressionsData: posts.some((p) => p.impressions != null),
    bestPlatform: pickBestGroup(posts, (p) => p.platform),
    bestCategory: pickBestGroup(posts, (p) => p.contentCategory),
  };
}

// ---------------------------------------------------------------------------
// Group performance (platform / category / purpose / post type)
// ---------------------------------------------------------------------------

export interface GroupPerformance {
  name: string;
  postCount: number;
  totalEngagement: number;
  avgEngagementRate: number | null;
}

export function buildGroupPerformance(
  posts: CleanedPost[],
  keyFn: (p: CleanedPost) => string | null,
): GroupPerformance[] {
  const groups = new Map<string, CleanedPost[]>();
  for (const post of posts) {
    const key = keyFn(post);
    if (!key) continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(post);
  }
  const results: GroupPerformance[] = Array.from(groups.entries()).map(([name, groupPosts]) => {
    const agg = aggregateMetrics(groupPosts);
    return {
      name,
      postCount: agg.postCount,
      totalEngagement: agg.totalEngagement,
      avgEngagementRate: agg.avgEngagementRate,
    };
  });
  return results.sort((a, b) => (b.avgEngagementRate ?? -1) - (a.avgEngagementRate ?? -1));
}

// ---------------------------------------------------------------------------
// Time series (engagement + post volume over time)
// ---------------------------------------------------------------------------

export type TimeBucketGranularity = "day" | "week" | "month";

export interface TimeSeriesPoint {
  key: string; // sortable ISO key
  label: string; // display label
  postCount: number;
  totalEngagement: number;
  avgEngagementRate: number | null;
}

function isoWeekKey(date: Date): { key: string; label: string } {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = (d.getUTCDay() + 6) % 7; // Monday = 0
  d.setUTCDate(d.getUTCDate() - dayNum); // back to Monday of this week
  const key = d.toISOString().slice(0, 10);
  const label = d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  return { key, label: `Wk of ${label}` };
}

function monthKey(date: Date): { key: string; label: string } {
  const key = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
  const label = date.toLocaleDateString(undefined, { month: "short", year: "numeric" });
  return { key, label };
}

function dayKey(date: Date): { key: string; label: string } {
  const key = date.toISOString().slice(0, 10);
  const label = date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  return { key, label };
}

/** Chooses a bucket size so charts stay readable regardless of how wide the date range is. */
export function pickGranularity(posts: CleanedPost[]): TimeBucketGranularity {
  const dates = posts.map((p) => p.postDate).filter((d): d is string => !!d).sort();
  if (dates.length < 2) return "day";
  const spanDays =
    (new Date(dates[dates.length - 1]!).getTime() - new Date(dates[0]!).getTime()) / (1000 * 60 * 60 * 24);
  if (spanDays <= 45) return "day";
  if (spanDays <= 180) return "week";
  return "month";
}

export function buildTimeSeries(posts: CleanedPost[]): { points: TimeSeriesPoint[]; available: boolean } {
  const dated = posts.filter((p) => !!p.postDate);
  if (dated.length === 0) return { points: [], available: false };

  const granularity = pickGranularity(dated);
  const buckets = new Map<string, { label: string; posts: CleanedPost[] }>();

  for (const post of dated) {
    const date = new Date(`${post.postDate}T00:00:00Z`);
    const { key, label } =
      granularity === "day" ? dayKey(date) : granularity === "week" ? isoWeekKey(date) : monthKey(date);
    if (!buckets.has(key)) buckets.set(key, { label, posts: [] });
    buckets.get(key)!.posts.push(post);
  }

  const points: TimeSeriesPoint[] = Array.from(buckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, { label, posts: bucketPosts }]) => {
      const agg = aggregateMetrics(bucketPosts);
      return {
        key,
        label,
        postCount: agg.postCount,
        totalEngagement: agg.totalEngagement,
        avgEngagementRate: agg.avgEngagementRate,
      };
    });

  return { points, available: true };
}

// ---------------------------------------------------------------------------
// Best posting day of week
// ---------------------------------------------------------------------------

const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export interface DayOfWeekPerformance {
  day: string;
  postCount: number;
  avgEngagementRate: number | null;
  totalEngagement: number;
}

export function buildDayOfWeekPerformance(posts: CleanedPost[]): { points: DayOfWeekPerformance[]; available: boolean } {
  const dated = posts.filter((p) => !!p.postDate);
  if (dated.length === 0) return { points: [], available: false };

  const groups: CleanedPost[][] = Array.from({ length: 7 }, () => []);
  for (const post of dated) {
    const day = new Date(`${post.postDate}T00:00:00Z`).getUTCDay();
    groups[day]!.push(post);
  }

  const points = WEEKDAY_LABELS.map((day, i) => {
    const agg = aggregateMetrics(groups[i]!);
    return {
      day,
      postCount: agg.postCount,
      avgEngagementRate: agg.avgEngagementRate,
      totalEngagement: agg.totalEngagement,
    };
  });

  return { points, available: true };
}

// ---------------------------------------------------------------------------
// Best posting hour -- unavailable unless the dataset carries time-of-day data.
// The current post model only tracks a calendar date (postDate), never a time,
// so this is always reported unavailable rather than guessed.
// ---------------------------------------------------------------------------

export function buildHourOfDayPerformance(): { points: never[]; available: false } {
  return { points: [], available: false };
}

// ---------------------------------------------------------------------------
// Reach vs engagement scatter
// ---------------------------------------------------------------------------

export interface ReachEngagementPoint {
  postId: string;
  platform: string | null;
  reach: number;
  engagement: number;
}

const SCATTER_SAMPLE_LIMIT = 300;

export function buildReachVsEngagement(posts: CleanedPost[]): { points: ReachEngagementPoint[]; available: boolean } {
  const candidates = posts.filter((p) => p.reach != null && p.reach > 0);
  if (candidates.length === 0) return { points: [], available: false };

  // Sample evenly across the dataset if there are too many points to render legibly.
  const step = Math.max(1, Math.ceil(candidates.length / SCATTER_SAMPLE_LIMIT));
  const points: ReachEngagementPoint[] = [];
  for (let i = 0; i < candidates.length; i += step) {
    const post = candidates[i]!;
    points.push({
      postId: post.postId ?? `row-${post.sourceRowIndex}`,
      platform: post.platform,
      reach: post.reach!,
      engagement: calcTotalEngagement(post),
    });
  }

  return { points, available: true };
}

export { sum };
