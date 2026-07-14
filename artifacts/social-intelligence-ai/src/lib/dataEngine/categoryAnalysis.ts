// Content Categories analysis: per-category performance breakdown, best/worst
// posts, trend detection, and over/under-representation insights.
import type { CleanedPost } from "./types";
import { aggregateMetrics, calcTotalEngagement, calcEngagementRate, safeDivide, sum } from "./metrics";

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1]! + sorted[mid]!) / 2 : sorted[mid]!;
}

export type CategoryTrend = "improving" | "declining" | "flat" | null;

export interface CategoryStats {
  name: string;
  postCount: number;
  pctOfPosts: number; // 0..1, share of all categorized posts
  totalEngagement: number;
  avgEngagement: number | null;
  medianEngagement: number | null;
  avgEngagementRate: number | null; // mean of (engagement / reach) across posts in this category
  pctOfTotalEngagement: number; // 0..1, share of all engagement across categorized posts
  totalReach: number;
  hasReachData: boolean;
  bestPost: CleanedPost | null;
  worstPost: CleanedPost | null;
  trend: CategoryTrend;
  trendChangePct: number | null; // signed % change from earlier half to later half of the date range
}

export interface CategoryAnalysis {
  stats: CategoryStats[];
  available: boolean;
  totalCategorizedPosts: number;
}

/** Detects a trend by splitting a category's dated posts into two halves and comparing avg engagement. */
function detectTrend(posts: CleanedPost[]): { trend: CategoryTrend; changePct: number | null } {
  const dated = posts.filter((p) => !!p.postDate).sort((a, b) => (a.postDate! < b.postDate! ? -1 : 1));
  if (dated.length < 4) return { trend: null, changePct: null };

  const mid = Math.floor(dated.length / 2);
  const earlier = dated.slice(0, mid);
  const later = dated.slice(mid);

  const earlierAvg = safeDivide(sum(earlier.map(calcTotalEngagement)), earlier.length);
  const laterAvg = safeDivide(sum(later.map(calcTotalEngagement)), later.length);
  if (earlierAvg == null || laterAvg == null || earlierAvg === 0) return { trend: null, changePct: null };

  const changePct = (laterAvg - earlierAvg) / earlierAvg;
  const THRESHOLD = 0.1; // ignore noise under +/-10%
  if (changePct > THRESHOLD) return { trend: "improving", changePct };
  if (changePct < -THRESHOLD) return { trend: "declining", changePct };
  return { trend: "flat", changePct };
}

function pickExtremePost(posts: CleanedPost[], direction: "best" | "worst"): CleanedPost | null {
  const withEngagement = posts.map((post) => ({ post, engagement: calcTotalEngagement(post) }));
  if (withEngagement.length === 0) return null;
  return withEngagement.reduce((extreme, current) =>
    direction === "best"
      ? current.engagement > extreme.engagement
        ? current
        : extreme
      : current.engagement < extreme.engagement
        ? current
        : extreme,
  ).post;
}

/** Builds per-category performance stats for every post that has a content category assigned. */
export function buildCategoryAnalysis(posts: CleanedPost[]): CategoryAnalysis {
  const categorized = posts.filter((p) => !!p.contentCategory);
  if (categorized.length === 0) {
    return { stats: [], available: false, totalCategorizedPosts: 0 };
  }

  const groups = new Map<string, CleanedPost[]>();
  for (const post of categorized) {
    const key = post.contentCategory!;
    (groups.get(key) ?? groups.set(key, []).get(key)!).push(post);
  }

  const grandTotalEngagement = sum(categorized.map(calcTotalEngagement));

  const stats: CategoryStats[] = Array.from(groups.entries()).map(([name, groupPosts]) => {
    const agg = aggregateMetrics(groupPosts);
    const engagements = groupPosts.map(calcTotalEngagement);
    const { trend, changePct } = detectTrend(groupPosts);

    return {
      name,
      postCount: agg.postCount,
      pctOfPosts: safeDivide(agg.postCount, categorized.length) ?? 0,
      totalEngagement: agg.totalEngagement,
      avgEngagement: agg.avgEngagementPerPost,
      medianEngagement: median(engagements),
      avgEngagementRate: agg.avgEngagementRate,
      pctOfTotalEngagement: safeDivide(agg.totalEngagement, grandTotalEngagement) ?? 0,
      totalReach: agg.totalReach,
      hasReachData: groupPosts.some((p) => p.reach != null),
      bestPost: pickExtremePost(groupPosts, "best"),
      worstPost: pickExtremePost(groupPosts, "worst"),
      trend,
      trendChangePct: changePct,
    };
  });

  stats.sort((a, b) => b.totalEngagement - a.totalEngagement);

  return { stats, available: true, totalCategorizedPosts: categorized.length };
}

export type CategoryInsightType = "over-represented" | "under-represented" | "improving" | "declining";

export interface CategoryInsight {
  type: CategoryInsightType;
  category: string;
  message: string;
}

/**
 * Flags categories whose share of posts is meaningfully out of step with their share of
 * engagement (over/under-represented), and categories with a clear engagement trend.
 * Only surfaces insights when there's enough data for them to be meaningful.
 */
export function buildCategoryInsights(analysis: CategoryAnalysis): CategoryInsight[] {
  if (!analysis.available || analysis.stats.length < 2) return [];
  const insights: CategoryInsight[] = [];
  const MIN_POSTS_FOR_REPRESENTATION_INSIGHT = 3;
  const REPRESENTATION_GAP_THRESHOLD = 0.15; // 15 percentage points

  for (const cat of analysis.stats) {
    if (cat.postCount >= MIN_POSTS_FOR_REPRESENTATION_INSIGHT) {
      const gap = cat.pctOfPosts - cat.pctOfTotalEngagement;
      if (gap > REPRESENTATION_GAP_THRESHOLD) {
        insights.push({
          type: "over-represented",
          category: cat.name,
          message: `"${cat.name}" makes up ${Math.round(cat.pctOfPosts * 100)}% of your posts but only ${Math.round(cat.pctOfTotalEngagement * 100)}% of engagement -- consider posting less of this and reallocating to higher-performing categories.`,
        });
      } else if (gap < -REPRESENTATION_GAP_THRESHOLD) {
        insights.push({
          type: "under-represented",
          category: cat.name,
          message: `"${cat.name}" drives ${Math.round(cat.pctOfTotalEngagement * 100)}% of engagement from just ${Math.round(cat.pctOfPosts * 100)}% of posts -- this category is under-used relative to how well it performs.`,
        });
      }
    }

    if (cat.trend === "improving" && cat.trendChangePct != null) {
      insights.push({
        type: "improving",
        category: cat.name,
        message: `"${cat.name}" is trending up: average engagement rose ${Math.round(cat.trendChangePct * 100)}% from the first half to the second half of its posting history.`,
      });
    } else if (cat.trend === "declining" && cat.trendChangePct != null) {
      insights.push({
        type: "declining",
        category: cat.name,
        message: `"${cat.name}" is trending down: average engagement fell ${Math.round(Math.abs(cat.trendChangePct) * 100)}% from the first half to the second half of its posting history.`,
      });
    }
  }

  return insights;
}

export { calcEngagementRate };
