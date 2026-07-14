import { useMemo, useState } from "react";
import { useLocation } from "wouter";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Bot,
  CheckCheck,
  CheckCircle2,
  Download,
  LayoutGrid,
  Loader2,
  Minus,
  RefreshCw,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Trophy,
  Upload,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { useDataset } from "@/lib/dataEngine/DatasetContext";
import { MetricCard } from "@/components/dashboard/MetricCard";
import { useClassifyCaptions } from "@workspace/api-client-react";
import {
  buildCategoryAnalysis,
  buildCategoryInsights,
  type CategoryInsight,
  type CategoryStats,
} from "@/lib/dataEngine/categoryAnalysis";
import { getFilterOptions } from "@/lib/dataEngine/dashboardMetrics";
import { calcTotalEngagement } from "@/lib/dataEngine/metrics";
import { exportPostsToCsv } from "@/lib/dataEngine/exportHelpers";
import {
  chunk,
  classificationId,
  confidenceLabel,
  getHighConfidenceThreshold,
  MAX_CAPTIONS_PER_BATCH,
  mergeClassificationResults,
  splitUncategorizedPosts,
  STARTER_CATEGORIES,
  type ClassificationSuggestion,
} from "@/lib/dataEngine/aiClassification";
import type { CleanedPost } from "@/lib/dataEngine/types";
import { useAiConsent } from "@/lib/dataEngine/AiConsentContext";

function formatNumber(value: number): string {
  return value.toLocaleString(undefined, { maximumFractionDigits: 0 });
}

function formatPercent(value: number | null): string {
  if (value == null) return "--";
  return `${(value * 100).toLocaleString(undefined, { maximumFractionDigits: 1 })}%`;
}

const INSIGHT_STYLES: Record<CategoryInsight["type"], { icon: typeof ArrowUpRight; className: string }> = {
  "over-represented": { icon: ArrowDownRight, className: "text-amber-600 dark:text-amber-500" },
  "under-represented": { icon: ArrowUpRight, className: "text-blue-600 dark:text-blue-500" },
  improving: { icon: ArrowUpRight, className: "text-green-600 dark:text-green-500" },
  declining: { icon: ArrowDownRight, className: "text-red-600 dark:text-red-500" },
};

const TREND_LABELS: Record<NonNullable<CategoryStats["trend"]> | "none", string> = {
  improving: "Improving",
  declining: "Declining",
  flat: "Flat",
  none: "Not enough data",
};

function TrendBadge({ trend }: { trend: CategoryStats["trend"] }) {
  if (trend === "improving") {
    return (
      <Badge className="gap-1 bg-green-600/15 text-green-700 dark:text-green-400 hover:bg-green-600/15">
        <ArrowUpRight className="h-3 w-3" /> Improving
      </Badge>
    );
  }
  if (trend === "declining") {
    return (
      <Badge className="gap-1 bg-red-600/15 text-red-700 dark:text-red-400 hover:bg-red-600/15">
        <ArrowDownRight className="h-3 w-3" /> Declining
      </Badge>
    );
  }
  if (trend === "flat") {
    return (
      <Badge variant="secondary" className="gap-1">
        <Minus className="h-3 w-3" /> Flat
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="text-muted-foreground">
      {TREND_LABELS.none}
    </Badge>
  );
}

function ConfidenceBadge({ value }: { value: number }) {
  const label = confidenceLabel(value);
  const className =
    label === "high"
      ? "bg-green-600/15 text-green-700 dark:text-green-400 hover:bg-green-600/15"
      : label === "medium"
        ? "bg-amber-600/15 text-amber-700 dark:text-amber-400 hover:bg-amber-600/15"
        : "bg-red-600/15 text-red-700 dark:text-red-400 hover:bg-red-600/15";
  return (
    <Badge className={className} data-testid={`badge-confidence-${label}`}>
      {Math.round(value * 100)}%
    </Badge>
  );
}

function PostPreview({ post }: { post: CleanedPost | null }) {
  if (!post) return <span className="text-xs text-muted-foreground italic">Not available</span>;
  return (
    <div className="min-w-0">
      <p className="text-xs truncate max-w-[220px]" title={post.caption ?? undefined}>
        {post.caption ?? "(no caption)"}
      </p>
      <div className="flex items-center gap-1.5 mt-0.5">
        {post.platform && (
          <Badge variant="outline" className="text-[10px] px-1 py-0">
            {post.platform}
          </Badge>
        )}
        <span className="text-[10px] text-muted-foreground tabular-nums">
          {formatNumber(calcTotalEngagement(post))} eng.
        </span>
      </div>
    </div>
  );
}

export default function ContentCategoriesPage() {
  const [, navigate] = useLocation();
  const { dataset, setDataset } = useDataset();
  const { toast } = useToast();
  const classifyMutation = useClassifyCaptions();

  const [suggestions, setSuggestions] = useState<ClassificationSuggestion[] | null>(null);
  const [skippedNoCaptionCount, setSkippedNoCaptionCount] = useState(0);
  const [isClassifying, setIsClassifying] = useState(false);
  const [classifyProgress, setClassifyProgress] = useState<{ done: number; total: number } | null>(null);
  const [classifyError, setClassifyError] = useState<string | null>(null);
  const [editedCategories, setEditedCategories] = useState<Record<string, string>>({});
  const [editedPurposes, setEditedPurposes] = useState<Record<string, string>>({});

  const posts = dataset?.cleanedPosts ?? [];
  const analysis = useMemo(() => buildCategoryAnalysis(posts), [posts]);
  const insights = useMemo(() => buildCategoryInsights(analysis), [analysis]);
  const filterOptions = useMemo(() => getFilterOptions(posts), [posts]);
  const { classifiable, skippedNoCaption } = useMemo(() => splitUncategorizedPosts(posts), [posts]);

  const bestCategory = analysis.stats[0] ?? null;
  const hadNoExistingCategories = filterOptions.contentCategories.length === 0;
  const highConfidenceThreshold = getHighConfidenceThreshold();

  const { requestAiConsent } = useAiConsent();

  async function runClassification() {
    if (classifiable.length === 0) return;
    const consented = await requestAiConsent();
    if (!consented) return;
    setIsClassifying(true);
    setClassifyError(null);
    setSuggestions(null);
    setSkippedNoCaptionCount(skippedNoCaption.length);
    setEditedCategories({});
    setEditedPurposes({});

    const categories = filterOptions.contentCategories.length > 0 ? filterOptions.contentCategories : STARTER_CATEGORIES;
    const purposes = filterOptions.contentPurposes.length > 0 ? filterOptions.contentPurposes : undefined;
    const batches = chunk(classifiable, MAX_CAPTIONS_PER_BATCH);
    setClassifyProgress({ done: 0, total: batches.length });

    try {
      const allResults: ClassificationSuggestion[] = [];
      for (const batch of batches) {
        const response = await classifyMutation.mutateAsync({
          data: {
            captions: batch.map((post) => ({ id: classificationId(post), caption: post.caption ?? "" })),
            categories,
            purposes,
          },
        });
        allResults.push(...mergeClassificationResults(batch, response.results));
        setClassifyProgress((prev) => (prev ? { ...prev, done: prev.done + 1 } : prev));
      }
      setSuggestions(allResults);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "The AI service is temporarily unavailable. Please try again.";
      setClassifyError(message);
    } finally {
      setIsClassifying(false);
    }
  }

  function applyClassifications(toApply: ClassificationSuggestion[]) {
    if (!dataset || toApply.length === 0) return;
    const updates = new Map(
      toApply.map((s) => [
        s.sourceRowIndex,
        {
          category: editedCategories[s.id] ?? s.category,
          purpose: editedPurposes[s.id] ?? s.purpose,
        },
      ]),
    );
    const nextPosts = dataset.cleanedPosts.map((post) => {
      const update = updates.get(post.sourceRowIndex);
      if (!update) return post;
      return {
        ...post,
        contentCategory: update.category,
        contentPurpose: update.purpose ?? post.contentPurpose,
      };
    });
    setDataset({ ...dataset, cleanedPosts: nextPosts });
    const appliedIds = new Set(toApply.map((s) => s.id));
    setSuggestions((prev) => (prev ? prev.filter((s) => !appliedIds.has(s.id)) : prev));
    toast({
      title: toApply.length === 1 ? "Category applied" : `${toApply.length} categories applied`,
      description: "The dataset has been updated with the accepted classification(s).",
    });
  }

  function rejectSuggestion(id: string) {
    setSuggestions((prev) => (prev ? prev.filter((s) => s.id !== id) : prev));
  }

  function downloadClassifiedDataset() {
    if (!dataset) return;
    exportPostsToCsv(dataset.cleanedPosts, dataset.fileName.replace(/\.[^.]+$/, "") || "classified_posts");
    toast({ title: "Download started", description: "Exporting the current dataset with its category labels." });
  }

  if (!dataset) {
    return (
      <div className="max-w-3xl mx-auto px-6 py-16">
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <LayoutGrid className="h-6 w-6" />
            </EmptyMedia>
            <EmptyTitle>No dataset loaded</EmptyTitle>
            <EmptyDescription>
              Upload a file or load the demo dataset to analyze and classify your content categories.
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

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Content Categories</h1>
        <p className="text-sm text-muted-foreground mt-1">
          See how each content category performs, then let AI classify anything that isn't categorized yet in{" "}
          <span className="font-medium text-foreground">{dataset.fileName}</span>.
        </p>
      </div>

      {/* Overview metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          label="Content categories"
          value={formatNumber(analysis.stats.length)}
          formula="Distinct content categories present"
          icon={LayoutGrid}
          unavailable={!analysis.available}
          unavailableReason="No categorized posts yet"
          testId="metric-card-category-count"
        />
        <MetricCard
          label="Categorized posts"
          value={formatNumber(analysis.totalCategorizedPosts)}
          formula={`${formatPercent(posts.length > 0 ? analysis.totalCategorizedPosts / posts.length : null)} of ${formatNumber(posts.length)} posts`}
          icon={CheckCircle2}
          testId="metric-card-categorized-posts"
        />
        <MetricCard
          label="Uncategorized posts"
          value={formatNumber(classifiable.length + skippedNoCaption.length)}
          formula={
            skippedNoCaption.length > 0
              ? `${formatNumber(skippedNoCaption.length)} have no caption to classify`
              : "Ready for AI classification"
          }
          icon={Sparkles}
          testId="metric-card-uncategorized-posts"
        />
        <MetricCard
          label="Best-performing category"
          value={bestCategory?.name ?? "--"}
          formula={bestCategory ? `${formatNumber(bestCategory.totalEngagement)} total engagement` : undefined}
          icon={Trophy}
          unavailable={!bestCategory}
          unavailableReason="No categorized posts yet"
          testId="metric-card-best-category"
        />
      </div>

      {/* Category performance table */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Category performance</CardTitle>
          <CardDescription>
            Per-category breakdown of volume, engagement, and trend across the categorized portion of your dataset.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!analysis.available ? (
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <LayoutGrid className="h-5 w-5" />
                </EmptyMedia>
                <EmptyTitle>No categorized posts yet</EmptyTitle>
                <EmptyDescription>
                  Run AI auto-classification below to assign categories, then this breakdown will populate.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <Table data-testid="table-category-performance">
              <TableHeader>
                <TableRow>
                  <TableHead>Category</TableHead>
                  <TableHead className="text-right">Posts</TableHead>
                  <TableHead className="text-right">% of posts</TableHead>
                  <TableHead className="text-right">Avg. engagement</TableHead>
                  <TableHead className="text-right">Median engagement</TableHead>
                  <TableHead className="text-right">Engagement rate</TableHead>
                  <TableHead className="text-right">Reach</TableHead>
                  <TableHead>Trend</TableHead>
                  <TableHead>Best post</TableHead>
                  <TableHead>Worst post</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {analysis.stats.map((stat) => (
                  <TableRow key={stat.name} data-testid={`row-category-${stat.name}`}>
                    <TableCell className="font-medium">{stat.name}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatNumber(stat.postCount)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatPercent(stat.pctOfPosts)}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {stat.avgEngagement != null ? formatNumber(stat.avgEngagement) : "--"}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {stat.medianEngagement != null ? formatNumber(stat.medianEngagement) : "--"}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{formatPercent(stat.avgEngagementRate)}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {stat.hasReachData ? formatNumber(stat.totalReach) : "--"}
                    </TableCell>
                    <TableCell>
                      <TrendBadge trend={stat.trend} />
                    </TableCell>
                    <TableCell>
                      <PostPreview post={stat.bestPost} />
                    </TableCell>
                    <TableCell>
                      <PostPreview post={stat.worstPost} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Insight highlights */}
      {insights.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Insight highlights</CardTitle>
            <CardDescription>Where your category mix and audience response are out of step, or shifting.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {insights.map((insight, i) => {
              const style = INSIGHT_STYLES[insight.type];
              const Icon = style.icon;
              return (
                <div
                  key={`${insight.type}-${insight.category}-${i}`}
                  className="flex items-start gap-3 rounded-md border border-border px-3 py-2.5"
                  data-testid={`row-insight-${i}`}
                >
                  <Icon className={`h-4 w-4 shrink-0 mt-0.5 ${style.className}`} />
                  <p className="text-sm">{insight.message}</p>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {/* AI auto-classification */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Bot className="h-4 w-4" />
            AI auto-classification
          </CardTitle>
          <CardDescription>
            {hadNoExistingCategories
              ? "This dataset has no content categories yet -- AI will propose a category system based on your captions and classify every post into it."
              : "Classify uncategorized posts into your existing content categories and purposes using AI."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {classifiable.length === 0 && skippedNoCaption.length === 0 && !suggestions ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <CheckCircle2 className="h-4 w-4 text-green-600 dark:text-green-500" />
              Every post already has a content category.
            </div>
          ) : (
            <>
              {!suggestions && !isClassifying && (
                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  <Button
                    className="gap-2 w-fit"
                    onClick={runClassification}
                    disabled={classifiable.length === 0}
                    data-testid="button-run-classification"
                  >
                    <Sparkles className="h-4 w-4" />
                    Classify {formatNumber(classifiable.length)} uncategorized post
                    {classifiable.length === 1 ? "" : "s"} with AI
                  </Button>
                  {classifiable.length > MAX_CAPTIONS_PER_BATCH && (
                    <span className="text-xs text-muted-foreground">
                      This will run in {Math.ceil(classifiable.length / MAX_CAPTIONS_PER_BATCH)} batches of up to{" "}
                      {MAX_CAPTIONS_PER_BATCH} posts.
                    </span>
                  )}
                  {skippedNoCaption.length > 0 && (
                    <span className="text-xs text-muted-foreground">
                      {formatNumber(skippedNoCaption.length)} post{skippedNoCaption.length === 1 ? "" : "s"} have no
                      caption text and can't be classified.
                    </span>
                  )}
                </div>
              )}

              {isClassifying && (
                <div className="space-y-2" data-testid="status-classifying">
                  <div className="flex items-center gap-2 text-sm">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Classifying with AI
                    {classifyProgress && classifyProgress.total > 1
                      ? ` -- batch ${classifyProgress.done + 1} of ${classifyProgress.total}`
                      : "..."}
                  </div>
                  {classifyProgress && classifyProgress.total > 1 && (
                    <Progress value={(classifyProgress.done / classifyProgress.total) * 100} />
                  )}
                </div>
              )}

              {classifyError && (
                <Alert variant="destructive" data-testid="alert-classify-error">
                  <AlertTriangle className="h-4 w-4" />
                  <AlertTitle>Classification failed</AlertTitle>
                  <AlertDescription className="flex items-center justify-between gap-3">
                    <span>{classifyError}</span>
                    <Button size="sm" variant="outline" className="gap-1.5 shrink-0" onClick={runClassification}>
                      <RefreshCw className="h-3.5 w-3.5" />
                      Retry
                    </Button>
                  </AlertDescription>
                </Alert>
              )}

              {suggestions && (
                <div className="space-y-3">
                  {suggestions.length === 0 ? (
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <CheckCircle2 className="h-4 w-4 text-green-600 dark:text-green-500" />
                      All suggestions have been reviewed.
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm text-muted-foreground">
                          Review each suggestion, edit if needed, then accept or reject it. Accepted labels are
                          applied to your dataset immediately.
                        </p>
                        <div className="flex items-center gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            className="gap-1.5"
                            onClick={() =>
                              applyClassifications(
                                suggestions.filter((s) => s.categoryConfidence >= highConfidenceThreshold),
                              )
                            }
                            disabled={!suggestions.some((s) => s.categoryConfidence >= highConfidenceThreshold)}
                            data-testid="button-accept-high-confidence"
                          >
                            <CheckCheck className="h-3.5 w-3.5" />
                            Accept all high-confidence ({formatNumber(highConfidenceThreshold * 100)}%+)
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="gap-1.5"
                            onClick={() => applyClassifications(suggestions)}
                            data-testid="button-accept-all"
                          >
                            <CheckCheck className="h-3.5 w-3.5" />
                            Accept all
                          </Button>
                        </div>
                      </div>

                      <Table data-testid="table-classification-suggestions">
                        <TableHeader>
                          <TableRow>
                            <TableHead>Post</TableHead>
                            <TableHead>Predicted category</TableHead>
                            <TableHead>Secondary category</TableHead>
                            <TableHead>Predicted purpose</TableHead>
                            <TableHead>Confidence</TableHead>
                            <TableHead>Explanation</TableHead>
                            <TableHead className="text-right">Actions</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {suggestions.map((s) => (
                            <TableRow key={s.id} data-testid={`row-suggestion-${s.id}`}>
                              <TableCell>
                                <PostPreview post={s.post} />
                              </TableCell>
                              <TableCell>
                                <Input
                                  value={editedCategories[s.id] ?? s.category}
                                  onChange={(e) =>
                                    setEditedCategories((prev) => ({ ...prev, [s.id]: e.target.value }))
                                  }
                                  className="h-8 w-[160px] text-sm"
                                  data-testid={`input-category-${s.id}`}
                                />
                              </TableCell>
                              <TableCell className="text-xs text-muted-foreground">
                                {s.secondaryCategory ?? "--"}
                              </TableCell>
                              <TableCell>
                                <Input
                                  value={editedPurposes[s.id] ?? s.purpose ?? ""}
                                  onChange={(e) => setEditedPurposes((prev) => ({ ...prev, [s.id]: e.target.value }))}
                                  placeholder="--"
                                  className="h-8 w-[140px] text-sm"
                                  data-testid={`input-purpose-${s.id}`}
                                />
                              </TableCell>
                              <TableCell>
                                <ConfidenceBadge value={s.categoryConfidence} />
                              </TableCell>
                              <TableCell className="text-xs text-muted-foreground max-w-[240px]">
                                {s.explanation}
                              </TableCell>
                              <TableCell className="text-right">
                                <div className="flex items-center justify-end gap-1">
                                  <Button
                                    size="icon"
                                    variant="ghost"
                                    className="h-7 w-7 text-green-600 dark:text-green-500"
                                    onClick={() => applyClassifications([s])}
                                    data-testid={`button-accept-${s.id}`}
                                  >
                                    <ThumbsUp className="h-3.5 w-3.5" />
                                  </Button>
                                  <Button
                                    size="icon"
                                    variant="ghost"
                                    className="h-7 w-7 text-red-600 dark:text-red-500"
                                    onClick={() => rejectSuggestion(s.id)}
                                    data-testid={`button-reject-${s.id}`}
                                  >
                                    <ThumbsDown className="h-3.5 w-3.5" />
                                  </Button>
                                </div>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </>
                  )}

                  <div className="flex items-center gap-2 pt-1">
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-1.5"
                      onClick={() => setSuggestions(null)}
                      data-testid="button-dismiss-suggestions"
                    >
                      <X className="h-3.5 w-3.5" />
                      Dismiss
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-1.5"
                      onClick={downloadClassifiedDataset}
                      data-testid="button-download-classified"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download classified dataset
                    </Button>
                  </div>
                </div>
              )}

              {!suggestions && !isClassifying && !classifyError && analysis.available && (
                <div className="pt-1">
                  <Button variant="outline" size="sm" className="gap-1.5" onClick={downloadClassifiedDataset}>
                    <Download className="h-3.5 w-3.5" />
                    Download classified dataset
                  </Button>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
