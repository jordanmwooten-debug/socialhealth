import { useMemo, useState } from "react";
import { useLocation } from "wouter";
import { Target, Upload } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { useDataset } from "@/lib/dataEngine/DatasetContext";
import { getFilterOptions } from "@/lib/dataEngine/dashboardMetrics";
import { buildCategoryAnalysis, buildCategoryInsights } from "@/lib/dataEngine/categoryAnalysis";
import { aggregateMetrics } from "@/lib/dataEngine/metrics";
import {
  useGenerateContentStrategy,
  useSummarizeMonthlyReport,
  type GenerateStrategyInput,
  type MonthlyReportSummary,
  type SummarizeReportInput,
} from "@workspace/api-client-react";
import {
  buildCalendarFromStrategy,
  buildContentGaps,
  buildHighPerformingThemes,
  buildMetricsToMonitor,
  buildPlatformInsights,
  buildPostingCadenceSummary,
  buildPostingTimeInsights,
  buildPostsPerCategory,
  buildRecommendedPlatformMix,
  buildRecommendedPostingDays,
  buildSuggestedCtas,
  buildSuggestedExperiments,
  buildTopPostsForReport,
  buildUnderperformingPatterns,
  buildCategoryPerformanceSummary,
  type CalendarPost,
} from "@/lib/dataEngine/strategyEngine";
import {
  exportCalendarToCsv,
  exportCalendarToExcel,
  exportMonthlyReportHtml,
  exportMonthlyReportPdf,
  type MonthlyReportData,
} from "@/lib/dataEngine/exportHelpers";
import {
  loadCalendarFromStorage,
  loadReportFromStorage,
  loadStrategyFromStorage,
  saveCalendarToStorage,
  saveStrategyToStorage,
  saveReportToStorage,
} from "@/lib/dataEngine/storage";
import { useAiConsent } from "@/lib/dataEngine/AiConsentContext";
import { loadSettings } from "@/lib/dataEngine/settings";
import { StrategyInputsForm, type StrategyInputs } from "@/components/strategy/StrategyInputsForm";
import { StrategyError, StrategyLoading, StrategyResults } from "@/components/strategy/StrategyResults";
import { CalendarView } from "@/components/strategy/CalendarView";
import { MonthlyReportView } from "@/components/strategy/MonthlyReportView";

function defaultDateRange(): { start: string; end: string; label: string } {
  const now = new Date();
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 2, 0));
  const label = start.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  return { start: start.toISOString().slice(0, 10), end: end.toISOString().slice(0, 10), label };
}

function daysBetween(start: string, end: string): number {
  const startMs = new Date(`${start}T00:00:00Z`).getTime();
  const endMs = new Date(`${end}T00:00:00Z`).getTime();
  const days = Math.round((endMs - startMs) / (1000 * 60 * 60 * 24)) + 1;
  return Math.min(90, Math.max(1, days));
}

function buildGoalsPayload(inputs: StrategyInputs): string | null {
  const parts = [
    inputs.goals.trim() && `Primary goals: ${inputs.goals.trim()}`,
    inputs.plannedPostCount && `Target planned posts for this period: ${inputs.plannedPostCount}`,
    inputs.requiredCategories.length > 0 && `Required content categories to include: ${inputs.requiredCategories.join(", ")}`,
    inputs.campaignThemes.length > 0 && `Campaign themes: ${inputs.campaignThemes.join(", ")}`,
    inputs.importantDates.length > 0 && `Important dates to plan around: ${inputs.importantDates.join(", ")}`,
    inputs.notes.trim() && `Additional notes: ${inputs.notes.trim()}`,
  ].filter((p): p is string => !!p);
  return parts.length > 0 ? parts.join(" | ") : null;
}

export default function ContentStrategyPage() {
  const [, navigate] = useLocation();
  const { dataset } = useDataset();
  const posts = useMemo(() => dataset?.cleanedPosts ?? [], [dataset]);

  const filterOptions = useMemo(() => getFilterOptions(posts), [posts]);
  const categoryAnalysis = useMemo(() => buildCategoryAnalysis(posts), [posts]);
  const categoryInsights = useMemo(() => buildCategoryInsights(categoryAnalysis), [categoryAnalysis]);

  const defaults = useMemo(defaultDateRange, []);
  const [inputs, setInputs] = useState<StrategyInputs>(() => ({
    monthLabel: defaults.label,
    startDate: defaults.start,
    endDate: defaults.end,
    plannedPostCount: 12,
    // Prefilled from Settings' "default platforms" so recurring users don't re-enter them every time.
    platforms: loadSettings().defaultPlatforms,
    goals: "",
    importantDates: [],
    requiredCategories: [],
    campaignThemes: [],
    notes: "",
  }));

  const { requestAiConsent } = useAiConsent();
  const [lastInput, setLastInput] = useState<GenerateStrategyInput | null>(null);
  const strategyMutation = useGenerateContentStrategy();
  const [calendarEntries, setCalendarEntries] = useState<CalendarPost[]>(() => loadCalendarFromStorage() ?? []);
  // Restores a previously generated strategy (e.g. after navigating away and back) so work isn't lost.
  const [restoredStrategy] = useState(() => loadStrategyFromStorage()?.strategy ?? null);

  const strategy = strategyMutation.data ?? restoredStrategy;

  async function handleGenerateStrategy() {
    const categoryPerformance = buildCategoryPerformanceSummary(categoryAnalysis);
    if (categoryPerformance.length === 0) return;
    const consented = await requestAiConsent();
    if (!consented) return;

    const input: GenerateStrategyInput = {
      categoryPerformance,
      topPurposes: filterOptions.contentPurposes.slice(0, 8),
      platforms: inputs.platforms.length > 0 ? inputs.platforms : filterOptions.platforms.slice(0, 5),
      postingCadenceSummary: buildPostingCadenceSummary(posts),
      goals: buildGoalsPayload(inputs),
      planningHorizonDays: daysBetween(inputs.startDate, inputs.endDate),
    };
    setLastInput(input);
    strategyMutation.mutate(
      { data: input },
      {
        onSuccess: (result) => {
          saveStrategyToStorage(result);
          const ctas = buildSuggestedCtas(inputs.goals);
          const built = buildCalendarFromStrategy(result.contentCalendar, inputs.startDate, inputs.goals, ctas);
          setCalendarEntries(built);
          saveCalendarToStorage(built);
        },
      },
    );
  }

  function handleRetryStrategy() {
    if (!lastInput) return;
    strategyMutation.mutate(
      { data: lastInput },
      {
        onSuccess: (result) => {
          saveStrategyToStorage(result);
          const ctas = buildSuggestedCtas(inputs.goals);
          const built = buildCalendarFromStrategy(result.contentCalendar, inputs.startDate, inputs.goals, ctas);
          setCalendarEntries(built);
          saveCalendarToStorage(built);
        },
      },
    );
  }

  function handleCalendarChange(entries: CalendarPost[]) {
    setCalendarEntries(entries);
    saveCalendarToStorage(entries);
  }

  // Derived, data-supported recommendations layered on top of the AI response.
  const postsPerCategory = useMemo(() => (strategy ? buildPostsPerCategory(strategy.contentCalendar) : []), [strategy]);
  const platformMix = useMemo(() => (strategy ? buildRecommendedPlatformMix(strategy.contentCalendar) : []), [strategy]);
  const postingDays = useMemo(() => buildRecommendedPostingDays(posts), [posts]);
  const highPerformingThemes = useMemo(
    () => buildHighPerformingThemes(categoryAnalysis, categoryInsights),
    [categoryAnalysis, categoryInsights],
  );
  const underperformingPatterns = useMemo(
    () => buildUnderperformingPatterns(categoryAnalysis, categoryInsights),
    [categoryAnalysis, categoryInsights],
  );
  const contentGaps = useMemo(
    () => buildContentGaps(inputs.requiredCategories, categoryAnalysis),
    [inputs.requiredCategories, categoryAnalysis],
  );
  const suggestedCtas = useMemo(() => buildSuggestedCtas(inputs.goals), [inputs.goals]);
  const suggestedExperiments = useMemo(
    () => buildSuggestedExperiments(categoryInsights, inputs.platforms.length > 0 ? inputs.platforms : filterOptions.platforms),
    [categoryInsights, inputs.platforms, filterOptions.platforms],
  );
  const metricsToMonitor = useMemo(() => buildMetricsToMonitor(posts), [posts]);
  const postIdeas = useMemo(
    () => strategy?.contentCalendar.map((c) => c.ideaSummary) ?? [],
    [strategy],
  );

  // Monthly report data
  const [reportSummaryOverride, setReportSummaryOverride] = useState<MonthlyReportSummary | null>(
    () => loadReportFromStorage()?.summary ?? null,
  );
  const reportMutation = useSummarizeMonthlyReport();
  const topPosts = useMemo(() => buildTopPostsForReport(posts), [posts]);
  const platformInsightsList = useMemo(() => buildPlatformInsights(posts), [posts]);
  const postingTimeInsights = useMemo(() => buildPostingTimeInsights(posts), [posts]);
  const reportGaps = useMemo(() => buildContentGaps(inputs.requiredCategories, categoryAnalysis), [inputs.requiredCategories, categoryAnalysis]);
  const agg = useMemo(() => aggregateMetrics(posts), [posts]);
  const reportSummary = reportMutation.data ?? reportSummaryOverride;

  async function handleGenerateReport() {
    const consented = await requestAiConsent();
    if (!consented) return;
    const categoryPerformance = buildCategoryPerformanceSummary(categoryAnalysis);
    const input: SummarizeReportInput = {
      periodLabel: inputs.monthLabel || "This period",
      categoryPerformance,
      topPosts: topPosts.map((p) => ({
        captionExcerpt: p.captionExcerpt,
        category: p.category,
        platform: p.platform,
        engagementRate: p.engagementRate,
      })),
      totalPosts: agg.postCount || null,
      avgEngagementRate: agg.avgEngagementRate,
      previousPeriodAvgEngagementRate: null,
    };
    reportMutation.mutate(
      { data: input },
      {
        onSuccess: (result) => {
          setReportSummaryOverride(result);
          saveReportToStorage({ periodLabel: input.periodLabel, generatedAt: new Date().toISOString(), summary: result });
        },
      },
    );
  }

  function buildReportExportData(): MonthlyReportData {
    return {
      periodLabel: inputs.monthLabel || "This period",
      generatedAt: new Date().toLocaleString(),
      orgName: loadSettings().defaultOrgName || null,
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
      categoryInsights: categoryInsights.map((c) => c.message),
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
      contentGaps: reportGaps,
      nextSteps: metricsToMonitor,
      executiveSummary: reportSummary?.executiveSummary ?? null,
      keyWins: reportSummary?.keyWins ?? [],
      areasForImprovement: reportSummary?.areasForImprovement ?? [],
    };
  }

  if (!dataset) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Target className="h-6 w-6" />
            </EmptyMedia>
            <EmptyTitle>No dataset loaded</EmptyTitle>
            <EmptyDescription>
              Upload a file or load the demo dataset to generate a data-grounded content strategy.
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

  const hasCategoryData = categoryAnalysis.available;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Content Strategy</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Generate an AI content strategy grounded in your historical performance, turn it into an editable
          calendar, and produce a downloadable monthly report.
        </p>
      </div>

      <Tabs defaultValue="strategy">
        <TabsList>
          <TabsTrigger value="strategy" data-testid="tab-strategy">Strategy</TabsTrigger>
          <TabsTrigger value="calendar" data-testid="tab-calendar">Calendar</TabsTrigger>
          <TabsTrigger value="report" data-testid="tab-report">Monthly Report</TabsTrigger>
        </TabsList>

        <TabsContent value="strategy" className="space-y-6 mt-6">
          {!hasCategoryData && (
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Target className="h-6 w-6" />
                </EmptyMedia>
                <EmptyTitle>No categorized posts yet</EmptyTitle>
                <EmptyDescription>
                  Assign content categories on the Content Categories page first -- the strategy is built from
                  category performance.
                </EmptyDescription>
              </EmptyHeader>
              <Button variant="outline" className="gap-2" onClick={() => navigate("/categories")} data-testid="button-go-categories">
                Go to Content Categories
              </Button>
            </Empty>
          )}

          <StrategyInputsForm
            value={inputs}
            onChange={setInputs}
            availablePlatforms={Array.from(new Set([...filterOptions.platforms, ...inputs.platforms]))}
            availableCategories={filterOptions.contentCategories}
            onSubmit={handleGenerateStrategy}
            isSubmitting={strategyMutation.isPending}
            canSubmit={hasCategoryData}
          />

          {strategyMutation.isPending && <StrategyLoading />}

          {strategyMutation.isError && (
            <StrategyError
              message={
                strategyMutation.error instanceof Error && strategyMutation.error.message
                  ? strategyMutation.error.message
                  : "The AI service is temporarily unavailable. Please try again in a moment."
              }
              onRetry={handleRetryStrategy}
            />
          )}

          {!strategyMutation.isPending && strategy && (
            <StrategyResults
              strategy={strategy}
              postsPerCategory={postsPerCategory}
              platformMix={platformMix}
              postingDays={postingDays}
              highPerformingThemes={highPerformingThemes}
              underperformingPatterns={underperformingPatterns}
              contentGaps={contentGaps}
              suggestedCtas={suggestedCtas}
              suggestedExperiments={suggestedExperiments}
              metricsToMonitor={metricsToMonitor}
              postIdeas={postIdeas}
            />
          )}
        </TabsContent>

        <TabsContent value="calendar" className="mt-6">
          <CalendarView
            entries={calendarEntries}
            onChange={handleCalendarChange}
            onExportCsv={() => exportCalendarToCsv(calendarEntries, `content_calendar_${inputs.monthLabel}`)}
            onExportExcel={() => exportCalendarToExcel(calendarEntries, `content_calendar_${inputs.monthLabel}`)}
          />
        </TabsContent>

        <TabsContent value="report" className="mt-6">
          <MonthlyReportView
            hasDataset={!!dataset}
            periodLabel={inputs.monthLabel || "This period"}
            keyMetrics={[
              { label: "Total posts", value: agg.postCount.toLocaleString() },
              { label: "Avg. engagement rate", value: agg.avgEngagementRate != null ? `${(agg.avgEngagementRate * 100).toFixed(1)}%` : "--" },
              { label: "Total engagement", value: agg.totalEngagement.toLocaleString() },
            ]}
            topPosts={topPosts}
            categoryInsightMessages={categoryInsights.map((c) => c.message)}
            platformInsights={platformInsightsList}
            postingTimeInsights={postingTimeInsights}
            contentGaps={reportGaps}
            nextSteps={metricsToMonitor}
            summary={reportSummary ?? null}
            isPending={reportMutation.isPending}
            isError={reportMutation.isError}
            errorMessage={reportMutation.error instanceof Error ? reportMutation.error.message : undefined}
            onGenerate={handleGenerateReport}
            onRetry={handleGenerateReport}
            onExportHtml={() => exportMonthlyReportHtml(buildReportExportData(), `monthly_report_${inputs.monthLabel}`)}
            onExportPdf={() => exportMonthlyReportPdf(buildReportExportData())}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
