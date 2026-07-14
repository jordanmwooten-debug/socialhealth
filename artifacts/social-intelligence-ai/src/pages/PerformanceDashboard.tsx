import { useMemo, useState } from "react";
import { useLocation } from "wouter";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Scatter,
  ScatterChart,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  Award,
  BarChart3,
  Eye,
  Gauge,
  Layers,
  TrendingUp,
  Trophy,
  Upload,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { useDataset } from "@/lib/dataEngine/DatasetContext";
import { MetricCard } from "@/components/dashboard/MetricCard";
import { ChartCard } from "@/components/dashboard/ChartCard";
import { ChartEmptyState } from "@/components/dashboard/ChartEmptyState";
import { DashboardFilters } from "@/components/dashboard/DashboardFilters";
import {
  applyFilters,
  buildDayOfWeekPerformance,
  buildGroupPerformance,
  buildHourOfDayPerformance,
  buildReachVsEngagement,
  buildTimeSeries,
  computeDashboardMetrics,
  DEFAULT_FILTERS,
  getFilterOptions,
  RANKING_OPTIONS,
  rankPosts,
  type DashboardFilters as FiltersType,
  type RankingBasis,
} from "@/lib/dataEngine/dashboardMetrics";
import { calcTotalEngagement } from "@/lib/dataEngine/metrics";
import type { CleanedPost } from "@/lib/dataEngine/types";

const GROUP_CHART_CONFIG = {
  avgEngagementRate: { label: "Avg. engagement rate", color: "hsl(var(--chart-1))" },
} satisfies ChartConfig;

const TIME_SERIES_CONFIG = {
  totalEngagement: { label: "Total engagement", color: "hsl(var(--chart-1))" },
  postCount: { label: "Posts", color: "hsl(var(--chart-3))" },
} satisfies ChartConfig;

const SCATTER_CONFIG = {
  engagement: { label: "Engagement", color: "hsl(var(--chart-2))" },
} satisfies ChartConfig;

function formatNumber(value: number): string {
  return value.toLocaleString(undefined, { maximumFractionDigits: 0 });
}

function formatPercent(value: number | null): string {
  if (value == null) return "--";
  return `${(value * 100).toLocaleString(undefined, { maximumFractionDigits: 1 })}%`;
}

function formatCompact(value: number): string {
  return Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 }).format(value);
}

export default function PerformanceDashboardPage() {
  const [, navigate] = useLocation();
  const { dataset } = useDataset();
  const [filters, setFilters] = useState<FiltersType>(DEFAULT_FILTERS);
  const [rankingBasis, setRankingBasis] = useState<RankingBasis>("totalEngagement");

  const allPosts = dataset?.cleanedPosts ?? [];
  const filterOptions = useMemo(() => getFilterOptions(allPosts), [allPosts]);
  const filteredPosts = useMemo(() => applyFilters(allPosts, filters), [allPosts, filters]);

  const metrics = useMemo(() => computeDashboardMetrics(filteredPosts), [filteredPosts]);
  const timeSeries = useMemo(() => buildTimeSeries(filteredPosts), [filteredPosts]);
  const platformPerf = useMemo(
    () => buildGroupPerformance(filteredPosts, (p) => p.platform),
    [filteredPosts],
  );
  const categoryPerf = useMemo(
    () => buildGroupPerformance(filteredPosts, (p) => p.contentCategory),
    [filteredPosts],
  );
  const purposePerf = useMemo(
    () => buildGroupPerformance(filteredPosts, (p) => p.contentPurpose),
    [filteredPosts],
  );
  const postTypePerf = useMemo(
    () => buildGroupPerformance(filteredPosts, (p) => p.postType),
    [filteredPosts],
  );
  const dayOfWeek = useMemo(() => buildDayOfWeekPerformance(filteredPosts), [filteredPosts]);
  const hourOfDay = useMemo(() => buildHourOfDayPerformance(), []);
  const reachVsEngagement = useMemo(() => buildReachVsEngagement(filteredPosts), [filteredPosts]);
  const topPosts = useMemo(
    () => rankPosts(filteredPosts, rankingBasis, "desc", 10),
    [filteredPosts, rankingBasis],
  );
  const lowestPosts = useMemo(
    () => rankPosts(filteredPosts, rankingBasis, "asc", 10),
    [filteredPosts, rankingBasis],
  );

  if (!dataset) {
    return (
      <div className="max-w-3xl mx-auto px-6 py-16">
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <BarChart3 className="h-6 w-6" />
            </EmptyMedia>
            <EmptyTitle>No dataset loaded</EmptyTitle>
            <EmptyDescription>
              Upload a file or load the demo dataset to see your Performance Dashboard.
            </EmptyDescription>
          </EmptyHeader>
          <Button className="gap-2" onClick={() => navigate("/upload")} data-testid="button-go-upload">
            <Upload className="h-4 w-4" />
            Go to Upload Data
          </Button>
        </Empty>
      </div>
    );
  }

  const noResultsAfterFilters = filteredPosts.length === 0;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Performance Dashboard</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Explore engagement, reach, and trends across every platform in{" "}
          <span className="font-medium text-foreground">{dataset.fileName}</span>.
        </p>
      </div>

      <DashboardFilters
        filters={filters}
        onChange={setFilters}
        options={filterOptions}
        resultCount={filteredPosts.length}
        totalCount={allPosts.length}
      />

      {noResultsAfterFilters ? (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <BarChart3 className="h-6 w-6" />
            </EmptyMedia>
            <EmptyTitle>No posts match these filters</EmptyTitle>
            <EmptyDescription>Try widening the date range or clearing a filter.</EmptyDescription>
          </EmptyHeader>
          <Button variant="outline" onClick={() => setFilters(DEFAULT_FILTERS)} data-testid="button-clear-filters">
            Reset filters
          </Button>
        </Empty>
      ) : (
        <>
          {/* Metric cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricCard
              label="Total posts"
              value={formatNumber(metrics.postCount)}
              formula="Count of posts matching filters"
              icon={Layers}
              testId="metric-card-total-posts"
            />
            <MetricCard
              label="Total engagement"
              value={formatNumber(metrics.totalEngagement)}
              formula="Sum of likes + comments + shares + saves + reactions"
              icon={Activity}
              testId="metric-card-total-engagement"
            />
            <MetricCard
              label="Avg. engagement / post"
              value={metrics.avgEngagementPerPost != null ? formatNumber(metrics.avgEngagementPerPost) : "--"}
              formula="Total engagement / total posts"
              icon={TrendingUp}
              unavailable={metrics.avgEngagementPerPost == null}
              unavailableReason="No posts to average"
              testId="metric-card-avg-engagement-per-post"
            />
            <MetricCard
              label="Avg. engagement rate"
              value={formatPercent(metrics.avgEngagementRate)}
              formula="Mean of (engagement / reach) across posts"
              icon={Gauge}
              unavailable={metrics.avgEngagementRate == null}
              unavailableReason="No reach data in this dataset"
              testId="metric-card-avg-engagement-rate"
            />
            <MetricCard
              label="Total reach"
              value={metrics.hasReachData ? formatNumber(metrics.totalReach) : "--"}
              formula="Sum of reach across posts"
              icon={Eye}
              unavailable={!metrics.hasReachData}
              unavailableReason="No reach data in this dataset"
              testId="metric-card-total-reach"
            />
            <MetricCard
              label="Total impressions"
              value={metrics.hasImpressionsData ? formatNumber(metrics.totalImpressions) : "--"}
              formula="Sum of impressions across posts"
              icon={Users}
              unavailable={!metrics.hasImpressionsData}
              unavailableReason="No impressions data in this dataset"
              testId="metric-card-total-impressions"
            />
            <MetricCard
              label="Best-performing platform"
              value={metrics.bestPlatform?.name ?? "--"}
              formula={
                metrics.bestPlatform
                  ? `Highest ${metrics.bestPlatform.avgEngagementRate != null ? "avg. engagement rate" : "avg. engagement per post"}`
                  : undefined
              }
              icon={Award}
              unavailable={!metrics.bestPlatform}
              unavailableReason="No platform data available"
              testId="metric-card-best-platform"
            />
            <MetricCard
              label="Best-performing category"
              value={metrics.bestCategory?.name ?? "--"}
              formula={
                metrics.bestCategory
                  ? `Highest ${metrics.bestCategory.avgEngagementRate != null ? "avg. engagement rate" : "avg. engagement per post"}`
                  : undefined
              }
              icon={Trophy}
              unavailable={!metrics.bestCategory}
              unavailableReason="No content category data available"
              testId="metric-card-best-category"
            />
          </div>

          {/* Time series charts */}
          <div className="grid lg:grid-cols-2 gap-4">
            <ChartCard
              title="Engagement over time"
              description="Total engagement per period, bucketed to keep the trend readable."
              testId="chart-engagement-over-time"
            >
              {timeSeries.available ? (
                <ChartContainer config={TIME_SERIES_CONFIG} className="aspect-auto h-[280px] w-full">
                  <LineChart data={timeSeries.points} margin={{ left: 8, right: 8 }}>
                    <CartesianGrid vertical={false} />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={24} />
                    <YAxis tickLine={false} axisLine={false} tickMargin={8} tickFormatter={formatCompact} width={44} />
                    <ChartTooltip content={<ChartTooltipContent indicator="line" />} />
                    <Line
                      type="monotone"
                      dataKey="totalEngagement"
                      stroke="var(--color-totalEngagement)"
                      strokeWidth={2}
                      dot={false}
                    />
                  </LineChart>
                </ChartContainer>
              ) : (
                <ChartEmptyState message="No post dates are available in this dataset, so engagement can't be plotted over time." />
              )}
            </ChartCard>

            <ChartCard
              title="Number of posts over time"
              description="Posting volume per period."
              testId="chart-posts-over-time"
            >
              {timeSeries.available ? (
                <ChartContainer config={TIME_SERIES_CONFIG} className="aspect-auto h-[280px] w-full">
                  <BarChart data={timeSeries.points} margin={{ left: 8, right: 8 }}>
                    <CartesianGrid vertical={false} />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={24} />
                    <YAxis tickLine={false} axisLine={false} tickMargin={8} width={36} allowDecimals={false} />
                    <ChartTooltip content={<ChartTooltipContent indicator="dot" />} />
                    <Bar dataKey="postCount" fill="var(--color-postCount)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ChartContainer>
              ) : (
                <ChartEmptyState message="No post dates are available in this dataset, so posting volume can't be plotted over time." />
              )}
            </ChartCard>
          </div>

          {/* Performance by dimension */}
          <div className="grid lg:grid-cols-2 gap-4">
            <GroupPerformanceChart title="Performance by platform" data={platformPerf} testId="chart-by-platform" />
            <GroupPerformanceChart
              title="Performance by content category"
              data={categoryPerf}
              testId="chart-by-category"
            />
            <GroupPerformanceChart
              title="Performance by content purpose"
              data={purposePerf}
              testId="chart-by-purpose"
            />
            <GroupPerformanceChart title="Performance by post type" data={postTypePerf} testId="chart-by-post-type" />
          </div>

          {/* Timing charts */}
          <div className="grid lg:grid-cols-2 gap-4">
            <ChartCard
              title="Best posting day of week"
              description="Average engagement rate by the day a post went out."
              testId="chart-day-of-week"
            >
              {dayOfWeek.available && dayOfWeek.points.some((p) => p.avgEngagementRate != null) ? (
                <ChartContainer config={GROUP_CHART_CONFIG} className="aspect-auto h-[260px] w-full">
                  <BarChart data={dayOfWeek.points} margin={{ left: 8, right: 8 }}>
                    <CartesianGrid vertical={false} />
                    <XAxis dataKey="day" tickLine={false} axisLine={false} tickMargin={8} />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      tickMargin={8}
                      width={44}
                      tickFormatter={(v: number) => `${(v * 100).toFixed(0)}%`}
                    />
                    <ChartTooltip
                      content={
                        <ChartTooltipContent
                          indicator="dot"
                          formatter={(value) => formatPercent(value as number)}
                        />
                      }
                    />
                    <Bar dataKey="avgEngagementRate" fill="var(--color-avgEngagementRate)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ChartContainer>
              ) : (
                <ChartEmptyState message="Not enough reach data to compute engagement rate by day of week." />
              )}
            </ChartCard>

            <ChartCard
              title="Best posting hour"
              description="Average engagement rate by hour of day."
              testId="chart-hour-of-day"
            >
              {hourOfDay.available ? null : (
                <ChartEmptyState message="This dataset only includes a post date, not a time of day, so hourly performance can't be calculated." />
              )}
            </ChartCard>
          </div>

          {/* Reach vs engagement */}
          <ChartCard
            title="Reach vs. engagement"
            description="Each point is a post -- see whether reach translates into engagement."
            testId="chart-reach-vs-engagement"
          >
            {reachVsEngagement.available ? (
              <ChartContainer config={SCATTER_CONFIG} className="aspect-auto h-[320px] w-full">
                <ScatterChart margin={{ left: 8, right: 8, top: 8 }}>
                  <CartesianGrid />
                  <XAxis
                    type="number"
                    dataKey="reach"
                    name="Reach"
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={formatCompact}
                  />
                  <YAxis
                    type="number"
                    dataKey="engagement"
                    name="Engagement"
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={formatCompact}
                    width={44}
                  />
                  <ZAxis range={[40, 40]} />
                  <ChartTooltip
                    cursor={{ strokeDasharray: "3 3" }}
                    content={<ChartTooltipContent indicator="dot" nameKey="engagement" />}
                  />
                  <Scatter data={reachVsEngagement.points} fill="var(--color-engagement)" />
                </ScatterChart>
              </ChartContainer>
            ) : (
              <ChartEmptyState message="No reach data is available in this dataset, so reach can't be compared to engagement." />
            )}
          </ChartCard>

          {/* Ranked posts */}
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <h2 className="text-lg font-semibold tracking-tight">Ranked posts</h2>
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">Rank by</span>
              <Select value={rankingBasis} onValueChange={(v) => setRankingBasis(v as RankingBasis)}>
                <SelectTrigger className="w-[200px]" data-testid="select-ranking-basis">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {RANKING_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid lg:grid-cols-2 gap-4">
            <RankedPostsList
              title="Top-performing posts"
              icon={ArrowUpRight}
              ranked={topPosts}
              basis={rankingBasis}
              testId="list-top-posts"
            />
            <RankedPostsList
              title="Lowest-performing posts"
              icon={ArrowDownRight}
              ranked={lowestPosts}
              basis={rankingBasis}
              testId="list-lowest-posts"
            />
          </div>
        </>
      )}
    </div>
  );
}

function GroupPerformanceChart({
  title,
  data,
  testId,
}: {
  title: string;
  data: { name: string; postCount: number; totalEngagement: number; avgEngagementRate: number | null }[];
  testId: string;
}) {
  const hasRateData = data.some((d) => d.avgEngagementRate != null);
  return (
    <ChartCard title={title} description="Average engagement rate per group." testId={testId}>
      {data.length === 0 ? (
        <ChartEmptyState message="No data available for this dimension in the current dataset." />
      ) : !hasRateData ? (
        <ChartEmptyState message="No reach data available, so engagement rate can't be computed for these groups." />
      ) : (
        <ChartContainer config={GROUP_CHART_CONFIG} className="aspect-auto h-[260px] w-full">
          <BarChart data={data} layout="vertical" margin={{ left: 8, right: 16 }}>
            <CartesianGrid horizontal={false} />
            <XAxis
              type="number"
              tickLine={false}
              axisLine={false}
              tickFormatter={(v: number) => `${(v * 100).toFixed(0)}%`}
            />
            <YAxis
              type="category"
              dataKey="name"
              tickLine={false}
              axisLine={false}
              width={110}
              tick={{ fontSize: 12 }}
            />
            <ChartTooltip
              content={<ChartTooltipContent indicator="dot" formatter={(value) => formatPercent(value as number)} />}
            />
            <Bar dataKey="avgEngagementRate" fill="var(--color-avgEngagementRate)" radius={[0, 4, 4, 0]}>
              {data.map((_, i) => (
                <Cell key={i} />
              ))}
            </Bar>
          </BarChart>
        </ChartContainer>
      )}
    </ChartCard>
  );
}

function RankedPostsList({
  title,
  icon: Icon,
  ranked,
  basis,
  testId,
}: {
  title: string;
  icon: typeof ArrowUpRight;
  ranked: { post: CleanedPost; value: number }[];
  basis: RankingBasis;
  testId: string;
}) {
  const basisLabel = RANKING_OPTIONS.find((o) => o.value === basis)?.label ?? "";
  return (
    <ChartCard title={title} description={`Ranked by ${basisLabel.toLowerCase()}.`} testId={testId}>
      {ranked.length === 0 ? (
        <ChartEmptyState message={`No posts have ${basisLabel.toLowerCase()} data to rank.`} />
      ) : (
        <ol className="space-y-2">
          {ranked.map((r, i) => (
            <li
              key={`${r.post.postId ?? r.post.sourceRowIndex}-${i}`}
              className="flex items-center gap-3 rounded-md border border-border px-3 py-2"
              data-testid={`row-ranked-post-${i}`}
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium">
                {i + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm truncate">{r.post.caption ?? "(no caption)"}</p>
                <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                  {r.post.platform && (
                    <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                      {r.post.platform}
                    </Badge>
                  )}
                  {r.post.contentCategory && (
                    <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                      {r.post.contentCategory}
                    </Badge>
                  )}
                  {r.post.postDate && (
                    <span className="text-[10px] text-muted-foreground">{r.post.postDate}</span>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0 text-sm font-semibold tabular-nums">
                <Icon className="h-3.5 w-3.5 text-muted-foreground" />
                {basis === "engagementRate" ? formatPercent(r.value) : formatNumber(r.value)}
              </div>
            </li>
          ))}
        </ol>
      )}
    </ChartCard>
  );
}

// Re-exported for potential reuse/testing.
export { calcTotalEngagement };
