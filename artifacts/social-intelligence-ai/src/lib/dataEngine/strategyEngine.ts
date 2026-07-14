// Content Strategy engine: turns historical performance data into the compact
// summaries sent to the AI strategy/report endpoints, and derives the extra
// data-supported recommendations (posting days, gaps, themes, metrics to watch)
// that those endpoints don't return. Every "data-supported" export here is
// computed purely from the loaded dataset; heuristic/general suggestions are
// kept in clearly separate functions so callers can label them accordingly.
import type { CategoryPerformanceSummary, ContentCalendarEntry } from "@workspace/api-client-react";
import type { CleanedPost } from "./types";
import { buildCategoryAnalysis, buildCategoryInsights, type CategoryAnalysis, type CategoryInsight } from "./categoryAnalysis";
import { aggregateMetrics, calcTotalEngagement } from "./metrics";
import { buildDayOfWeekPerformance, buildGroupPerformance, getFilterOptions } from "./dashboardMetrics";

// ---------------------------------------------------------------------------
// Inputs sent to the AI strategy/report endpoints (kept minimal on purpose)
// ---------------------------------------------------------------------------

const MAX_CATEGORY_PERFORMANCE = 30;

/** Builds the compact per-category performance summary the AI endpoints expect -- no raw posts. */
export function buildCategoryPerformanceSummary(analysis: CategoryAnalysis): CategoryPerformanceSummary[] {
  return analysis.stats.slice(0, MAX_CATEGORY_PERFORMANCE).map((stat) => ({
    category: stat.name,
    postCount: stat.postCount,
    avgEngagementRate: stat.avgEngagementRate ?? 0,
  }));
}

/** Describes current posting cadence in one short sentence, e.g. "3 posts/week on Instagram, 1/week on TikTok". */
export function buildPostingCadenceSummary(posts: CleanedPost[]): string | null {
  const dated = posts.filter((p) => !!p.postDate && !!p.platform);
  if (dated.length < 2) return null;

  const sortedDates = dated.map((p) => p.postDate!).sort();
  const spanDays = Math.max(
    1,
    (new Date(sortedDates[sortedDates.length - 1]!).getTime() - new Date(sortedDates[0]!).getTime()) /
      (1000 * 60 * 60 * 24),
  );
  const spanWeeks = Math.max(spanDays / 7, 1 / 7);

  const byPlatform = new Map<string, number>();
  for (const post of dated) {
    byPlatform.set(post.platform!, (byPlatform.get(post.platform!) ?? 0) + 1);
  }

  const parts = Array.from(byPlatform.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([platform, count]) => {
      const perWeek = count / spanWeeks;
      const rounded = perWeek >= 1 ? Math.round(perWeek * 10) / 10 : Math.round(perWeek * 100) / 100;
      return `${rounded}/week on ${platform}`;
    });

  return parts.length > 0 ? parts.join(", ") : null;
}

// ---------------------------------------------------------------------------
// Data-supported recommendations the AI response doesn't include
// ---------------------------------------------------------------------------

export interface RecommendedPostingDays {
  available: boolean;
  days: string[]; // best 1-3 weekdays by avg engagement rate
  reason: string;
}

/** Picks the weekdays with the strongest historical average engagement rate. */
export function buildRecommendedPostingDays(posts: CleanedPost[]): RecommendedPostingDays {
  const { points, available } = buildDayOfWeekPerformance(posts);
  const withData = points.filter((p) => p.postCount > 0 && p.avgEngagementRate != null);
  if (!available || withData.length < 2) {
    return {
      available: false,
      days: [],
      reason: "Not enough dated posts across different weekdays to recommend posting days.",
    };
  }
  const top = [...withData].sort((a, b) => (b.avgEngagementRate ?? 0) - (a.avgEngagementRate ?? 0)).slice(0, 3);
  return {
    available: true,
    days: top.map((p) => p.day),
    reason: "Based on average engagement rate by day of week in your historical posts.",
  };
}

export interface RecommendedPlatformMixEntry {
  platform: string;
  postCount: number;
  pct: number; // 0..1 share of the generated calendar
}

/** Derives the platform mix actually produced by the AI's calendar, so it's traceable to real output. */
export function buildRecommendedPlatformMix(calendar: ContentCalendarEntry[]): RecommendedPlatformMixEntry[] {
  const withPlatform = calendar.filter((e) => !!e.platform);
  if (withPlatform.length === 0) return [];
  const counts = new Map<string, number>();
  for (const entry of withPlatform) {
    counts.set(entry.platform!, (counts.get(entry.platform!) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([platform, postCount]) => ({ platform, postCount, pct: postCount / calendar.length }))
    .sort((a, b) => b.postCount - a.postCount);
}

export interface RecommendedCategoryMixEntry {
  category: string;
  postCount: number;
  pct: number;
}

/** Counts how many calendar slots the AI actually allocated to each category. */
export function buildPostsPerCategory(calendar: ContentCalendarEntry[]): RecommendedCategoryMixEntry[] {
  if (calendar.length === 0) return [];
  const counts = new Map<string, number>();
  for (const entry of calendar) {
    counts.set(entry.category, (counts.get(entry.category) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([category, postCount]) => ({ category, postCount, pct: postCount / calendar.length }))
    .sort((a, b) => b.postCount - a.postCount);
}

/** High-performing themes to repeat: categories that are improving or clearly winning, data-supported. */
export function buildHighPerformingThemes(analysis: CategoryAnalysis, insights: CategoryInsight[]): string[] {
  const messages: string[] = [];
  const improving = insights.filter((i) => i.type === "improving" || i.type === "under-represented");
  for (const insight of improving) messages.push(insight.message);

  const topByRate = [...analysis.stats]
    .filter((s) => s.avgEngagementRate != null && s.postCount >= 2)
    .sort((a, b) => (b.avgEngagementRate ?? 0) - (a.avgEngagementRate ?? 0))
    .slice(0, 2);
  for (const cat of topByRate) {
    const pct = Math.round((cat.avgEngagementRate ?? 0) * 1000) / 10;
    const msg = `"${cat.name}" has your highest average engagement rate (${pct}%) across ${cat.postCount} posts -- worth repeating.`;
    if (!messages.some((m) => m.includes(cat.name))) messages.push(msg);
  }
  return messages.slice(0, 5);
}

/** Underperforming patterns to avoid: declining or over-represented-but-weak categories, data-supported. */
export function buildUnderperformingPatterns(analysis: CategoryAnalysis, insights: CategoryInsight[]): string[] {
  const messages: string[] = [];
  const declining = insights.filter((i) => i.type === "declining" || i.type === "over-represented");
  for (const insight of declining) messages.push(insight.message);

  const bottomByRate = [...analysis.stats]
    .filter((s) => s.avgEngagementRate != null && s.postCount >= 2)
    .sort((a, b) => (a.avgEngagementRate ?? 0) - (b.avgEngagementRate ?? 0))
    .slice(0, 2);
  for (const cat of bottomByRate) {
    const pct = Math.round((cat.avgEngagementRate ?? 0) * 1000) / 10;
    const msg = `"${cat.name}" has your lowest average engagement rate (${pct}%) across ${cat.postCount} posts -- reconsider format or frequency.`;
    if (!messages.some((m) => m.includes(cat.name))) messages.push(msg);
  }
  return messages.slice(0, 5);
}

/** Content gaps: categories the user wants covered that are missing or barely present in the data. */
export function buildContentGaps(requiredCategories: string[], analysis: CategoryAnalysis): string[] {
  const gaps: string[] = [];
  const MIN_POSTS = 3;
  for (const required of requiredCategories) {
    const match = analysis.stats.find((s) => s.name.toLowerCase() === required.toLowerCase());
    if (!match) {
      gaps.push(`"${required}" has no historical posts in this dataset yet -- there's no track record to lean on.`);
    } else if (match.postCount < MIN_POSTS) {
      gaps.push(`"${required}" only has ${match.postCount} historical post${match.postCount === 1 ? "" : "s"} -- too few to judge performance reliably.`);
    }
  }
  return gaps;
}

/** Which metrics are worth watching, scoped to what this dataset actually tracks. */
export function buildMetricsToMonitor(posts: CleanedPost[]): string[] {
  const metrics: string[] = ["Average engagement rate per post", "Posts published per week vs. plan"];
  if (posts.some((p) => p.reach != null)) metrics.push("Reach per post");
  if (posts.some((p) => p.impressions != null)) metrics.push("Impressions per post");
  if (posts.some((p) => p.saves != null)) metrics.push("Save rate (saves / reach)");
  if (posts.some((p) => p.shares != null)) metrics.push("Share/amplification rate");
  if (posts.some((p) => p.linkClicks != null)) metrics.push("Click-through rate on link posts");
  metrics.push("Category mix adherence (planned vs. actual posts per category)");
  return metrics;
}

const GOAL_CTA_LIBRARY: Record<string, string[]> = {
  awareness: ["Follow for more like this", "Tag a friend who needs to see this", "Share to your story"],
  engagement: ["Drop your take in the comments", "Which one are you? Let us know below", "Save this for later"],
  conversion: ["Shop the link in bio", "Get started today -- link in bio", "Limited time, don't wait"],
  retention: ["Reply and tell us how it's going", "Show us how you use it", "Join the community -- link in bio"],
  traffic: ["Read the full story -- link in bio", "Full breakdown at the link", "More details in bio"],
};

/** Rule-based CTA suggestions keyed off stated goals -- a general suggestion, not derived from historical data. */
export function buildSuggestedCtas(goals: string): string[] {
  const lowerGoals = goals.toLowerCase();
  const matched = Object.entries(GOAL_CTA_LIBRARY)
    .filter(([key]) => lowerGoals.includes(key))
    .flatMap(([, ctas]) => ctas);
  const defaults = ["Save this post for later", "Comment your thoughts below", "Share with someone who'd find this useful"];
  const combined = Array.from(new Set([...matched, ...defaults]));
  return combined.slice(0, 6);
}

/** Rule-based experiment ideas informed by category insights -- general suggestions to validate, not guarantees. */
export function buildSuggestedExperiments(insights: CategoryInsight[], platforms: string[]): string[] {
  const experiments: string[] = [];
  const improving = insights.find((i) => i.type === "improving");
  const underrep = insights.find((i) => i.type === "under-represented");
  if (underrep) experiments.push(`Increase posting frequency for "${underrep.category}" for one month and compare engagement.`);
  if (improving) experiments.push(`Double down on the format/style used in "${improving.category}" recently and see if the trend continues.`);
  experiments.push("A/B test two hook styles (question vs. bold statement) on your top-performing category.");
  if (platforms.length > 1) {
    experiments.push(`Cross-post your best-performing ${platforms[0]} content to ${platforms[1]} and compare engagement rate.`);
  }
  experiments.push("Test posting at a different time of day for two weeks and compare against your usual schedule.");
  return experiments.slice(0, 5);
}

// ---------------------------------------------------------------------------
// Editable Monthly Calendar
// ---------------------------------------------------------------------------

export type CalendarPostStatus = "planned" | "scheduled" | "posted" | "skipped";

export interface CalendarPost {
  id: string;
  date: string; // ISO yyyy-MM-dd
  time: string; // HH:mm, editable, defaults to a suggested slot
  platform: string;
  category: string;
  goal: string;
  captionConcept: string;
  cta: string;
  status: CalendarPostStatus;
}

const DEFAULT_TIME_SLOTS = ["09:00", "12:00", "17:00", "19:00"];

/** Builds the editable calendar from a generated strategy's day-by-day entries and the planning inputs. */
export function buildCalendarFromStrategy(
  calendar: ContentCalendarEntry[],
  startDate: string,
  goals: string,
  ctaOptions: string[],
): CalendarPost[] {
  const start = new Date(`${startDate}T00:00:00Z`);
  return calendar.map((entry, i) => {
    const date = new Date(start);
    date.setUTCDate(date.getUTCDate() + entry.dayOffset);
    return {
      id: `cal-${i}-${entry.dayOffset}`,
      date: date.toISOString().slice(0, 10),
      time: DEFAULT_TIME_SLOTS[i % DEFAULT_TIME_SLOTS.length]!,
      platform: entry.platform ?? "",
      category: entry.category,
      goal: entry.purpose ?? goals ?? "",
      captionConcept: entry.ideaSummary,
      cta: ctaOptions[i % Math.max(ctaOptions.length, 1)] ?? "",
      status: "planned",
    };
  });
}

// ---------------------------------------------------------------------------
// Monthly report inputs
// ---------------------------------------------------------------------------

export interface TopPostForReport {
  captionExcerpt: string;
  category: string | null;
  platform: string | null;
  engagementRate: number;
}

const MAX_TOP_POSTS = 10;

/** Picks the top posts by engagement rate for the report, trimmed to short excerpts. */
export function buildTopPostsForReport(posts: CleanedPost[]): TopPostForReport[] {
  const withRate = posts
    .map((p) => {
      const totalEngagement = calcTotalEngagement(p);
      const rate = p.reach ? totalEngagement / p.reach : null;
      return { post: p, rate };
    })
    .filter((p): p is { post: CleanedPost; rate: number } => p.rate != null)
    .sort((a, b) => b.rate - a.rate)
    .slice(0, MAX_TOP_POSTS);

  return withRate.map(({ post, rate }) => ({
    captionExcerpt: (post.caption ?? "(no caption)").slice(0, 140),
    category: post.contentCategory,
    platform: post.platform,
    engagementRate: rate,
  }));
}

export interface ReportPlatformInsight {
  platform: string;
  postCount: number;
  avgEngagementRate: number | null;
}

export function buildPlatformInsights(posts: CleanedPost[]): ReportPlatformInsight[] {
  return buildGroupPerformance(posts, (p) => p.platform).map((g) => ({
    platform: g.name,
    postCount: g.postCount,
    avgEngagementRate: g.avgEngagementRate,
  }));
}

export interface ReportPostingTimeInsight {
  day: string;
  postCount: number;
  avgEngagementRate: number | null;
}

export function buildPostingTimeInsights(posts: CleanedPost[]): { points: ReportPostingTimeInsight[]; available: boolean } {
  const { points, available } = buildDayOfWeekPerformance(posts);
  return {
    available,
    points: points.map((p) => ({ day: p.day, postCount: p.postCount, avgEngagementRate: p.avgEngagementRate })),
  };
}

export function getPlatformsFromPosts(posts: CleanedPost[]): string[] {
  return getFilterOptions(posts).platforms;
}

// ---------------------------------------------------------------------------
// Monthly report data assembly (shared by the Content Strategy "Report" tab
// and the Export Center, so both build the exact same document from the same
// inputs -- the dataset plus whatever AI summary/period is currently stored).
// ---------------------------------------------------------------------------

import type { MonthlyReportData } from "./exportHelpers";
import type { MonthlyReportSummary } from "@workspace/api-client-react";

export interface BuildMonthlyReportDataOptions {
  posts: CleanedPost[];
  periodLabel: string;
  orgName?: string | null;
  summary?: MonthlyReportSummary | null;
  requiredCategories?: string[];
}

export function buildMonthlyReportData(options: BuildMonthlyReportDataOptions): MonthlyReportData {
  const { posts, periodLabel, orgName = null, summary = null, requiredCategories = [] } = options;
  const agg = aggregateMetrics(posts);
  const categoryAnalysis = buildCategoryAnalysis(posts);
  const topPosts = buildTopPostsForReport(posts);
  const platformInsightsList = buildPlatformInsights(posts);
  const postingTimeInsights = buildPostingTimeInsights(posts);
  const contentGaps = buildContentGaps(requiredCategories, categoryAnalysis);
  const metricsToMonitor = buildMetricsToMonitor(posts);

  return {
    periodLabel,
    generatedAt: new Date().toLocaleString(),
    orgName,
    keyMetrics: [
      { label: "Total posts", value: agg.postCount.toLocaleString() },
      { label: "Avg. engagement rate", value: agg.avgEngagementRate != null ? `${(agg.avgEngagementRate * 100).toFixed(1)}%` : "--" },
      { label: "Total engagement", value: agg.totalEngagement.toLocaleString() },
    ],
    topPosts: topPosts.map((p) => ({
      captionExcerpt: p.captionExcerpt,
      category: p.category,
      platform: p.platform,
      engagementRatePct: `${(p.engagementRate * 100).toFixed(1)}%`,
    })),
    categoryInsights: buildCategoryInsights(categoryAnalysis).map((c) => c.message),
    platformInsights: platformInsightsList.map((p) => ({
      platform: p.platform,
      postCount: p.postCount,
      avgEngagementRatePct: p.avgEngagementRate != null ? `${(p.avgEngagementRate * 100).toFixed(1)}%` : "--",
    })),
    postingTimeInsights: postingTimeInsights.available
      ? postingTimeInsights.points
          .filter((p) => p.postCount > 0)
          .map((p) => ({
            day: p.day,
            postCount: p.postCount,
            avgEngagementRatePct: p.avgEngagementRate != null ? `${(p.avgEngagementRate * 100).toFixed(1)}%` : "--",
          }))
      : null,
    contentGaps,
    nextSteps: metricsToMonitor,
    executiveSummary: summary?.executiveSummary ?? null,
    keyWins: summary?.keyWins ?? [],
    areasForImprovement: summary?.areasForImprovement ?? [],
  };
}

export { aggregateMetrics };
