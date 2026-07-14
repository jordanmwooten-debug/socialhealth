import { useMemo, useState } from "react";
import { useLocation } from "wouter";
import {
  AlertTriangle,
  BadgeCheck,
  Copy,
  Gauge,
  Hash,
  History,
  Lightbulb,
  ListChecks,
  MessageSquareText,
  RefreshCw,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Upload,
  Wand2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { useToast } from "@/hooks/use-toast";
import { useDataset } from "@/lib/dataEngine/DatasetContext";
import { getFilterOptions } from "@/lib/dataEngine/dashboardMetrics";
import { calcEngagementRate, calcTotalEngagement } from "@/lib/dataEngine/metrics";
import { findSimilarPosts, summarizePerformance, type SimilarPost } from "@/lib/dataEngine/captionSimilarity";
import {
  useAnalyzeCaption,
  type AnalyzeCaptionInput,
  type CaptionAnalysis,
  type CaptionPerformanceExample,
} from "@workspace/api-client-react";
import { useAiConsent } from "@/lib/dataEngine/AiConsentContext";

const PERFORMANCE_LEVEL_META: Record<
  CaptionAnalysis["predictedPerformanceLevel"],
  { label: string; className: string }
> = {
  low: { label: "Low", className: "bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/20" },
  medium: { label: "Average", className: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20" },
  high: { label: "High", className: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20" },
};

function formatPercent(value: number | null): string {
  if (value == null) return "--";
  return `${(value * 100).toLocaleString(undefined, { maximumFractionDigits: 1 })}%`;
}

function formatNumber(value: number): string {
  return value.toLocaleString(undefined, { maximumFractionDigits: 0 });
}

function dedupe(values: Array<string | null | undefined>): string[] {
  const cleaned = values.map((v) => v?.trim()).filter((v): v is string => !!v);
  return Array.from(new Set(cleaned));
}

export default function CaptionAnalyzerPage() {
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const { dataset } = useDataset();

  const [caption, setCaption] = useState("");
  const [platform, setPlatform] = useState("");
  const [intendedCategory, setIntendedCategory] = useState("");
  const [intendedGoal, setIntendedGoal] = useState("");
  const [desiredTone, setDesiredTone] = useState("");
  const [lastInput, setLastInput] = useState<AnalyzeCaptionInput | null>(null);

  const allPosts = dataset?.cleanedPosts ?? [];
  const filterOptions = useMemo(() => getFilterOptions(allPosts), [allPosts]);
  const hasCaptionedPosts = useMemo(() => allPosts.some((p) => !!p.caption?.trim()), [allPosts]);

  const allEngagementRates = useMemo(
    () => allPosts.map((p) => calcEngagementRate(p).engagementRate).filter((r): r is number => r != null),
    [allPosts],
  );

  const similarity = useMemo(() => findSimilarPosts(caption, allPosts, 5), [caption, allPosts]);

  const mutation = useAnalyzeCaption();

  function buildInput(): AnalyzeCaptionInput {
    const categories = dedupe([intendedCategory, ...filterOptions.contentCategories]);
    const purposes = dedupe([
      intendedGoal,
      desiredTone ? `Desired tone: ${desiredTone}` : null,
      ...filterOptions.contentPurposes,
    ]);
    const topPerformingExamples: CaptionPerformanceExample[] = similarity.similarPosts.slice(0, 3).map((s) => ({
      caption: s.post.caption ?? "",
      performanceSummary: summarizePerformance(s.engagementRate, allEngagementRates),
    }));

    return {
      caption: caption.trim(),
      platform: platform.trim() || null,
      categories,
      purposes,
      topPerformingExamples,
    };
  }

  const { requestAiConsent } = useAiConsent();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!caption.trim()) return;
    const consented = await requestAiConsent();
    if (!consented) return;
    const input = buildInput();
    setLastInput(input);
    mutation.mutate({ data: input });
  }

  function handleRetry() {
    if (!lastInput) return;
    mutation.mutate({ data: lastInput });
  }

  async function handleCopyRevised() {
    if (!mutation.data?.revisedCaption) return;
    try {
      await navigator.clipboard.writeText(mutation.data.revisedCaption);
      toast({ description: "Revised caption copied to clipboard." });
    } catch {
      toast({ description: "Couldn't copy to clipboard.", variant: "destructive" });
    }
  }

  const canSubmit = caption.trim().length > 0 && !mutation.isPending;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">AI Caption Analyzer</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Draft a caption, get an AI performance estimate and rewrite suggestions, and see how it compares to
          similar posts you've published before.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Draft caption</CardTitle>
          <CardDescription>Fill in what you know -- only the caption itself is required.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4" data-testid="form-caption-analyzer">
            <div className="space-y-1.5">
              <Label htmlFor="caption-input">Caption</Label>
              <Textarea
                id="caption-input"
                data-testid="input-caption"
                placeholder="Write or paste the caption you're about to post..."
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                rows={5}
                maxLength={5000}
              />
              <div className="text-xs text-muted-foreground">{caption.length} characters</div>
            </div>

            <div className="grid sm:grid-cols-3 gap-4">
              <FieldWithChips
                id="platform-input"
                label="Platform"
                placeholder="e.g. Instagram"
                value={platform}
                onChange={setPlatform}
                suggestions={filterOptions.platforms}
                testId="input-platform"
              />
              <FieldWithChips
                id="category-input"
                label="Intended category"
                placeholder="e.g. Product Update"
                value={intendedCategory}
                onChange={setIntendedCategory}
                suggestions={filterOptions.contentCategories}
                testId="input-intended-category"
              />
              <FieldWithChips
                id="goal-input"
                label="Intended goal"
                placeholder="e.g. Engagement"
                value={intendedGoal}
                onChange={setIntendedGoal}
                suggestions={filterOptions.contentPurposes}
                testId="input-intended-goal"
              />
            </div>

            <div className="space-y-1.5 sm:w-1/3">
              <Label htmlFor="tone-input">Desired tone (optional)</Label>
              <Input
                id="tone-input"
                data-testid="input-desired-tone"
                placeholder="e.g. playful and upbeat"
                value={desiredTone}
                onChange={(e) => setDesiredTone(e.target.value)}
              />
            </div>

            <div className="flex items-center gap-3">
              <Button type="submit" disabled={!canSubmit} className="gap-2" data-testid="button-analyze-caption">
                {mutation.isPending ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <Wand2 className="h-4 w-4" />
                )}
                {mutation.isPending ? "Analyzing..." : "Analyze caption"}
              </Button>
              {mutation.isPending && (
                <span className="text-xs text-muted-foreground">Calling the AI analyzer, this can take a few seconds...</span>
              )}
            </div>
          </form>
        </CardContent>
      </Card>

      {mutation.isError && (
        <Alert variant="destructive" data-testid="alert-analysis-error">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Couldn't analyze this caption</AlertTitle>
          <AlertDescription className="flex items-center justify-between gap-3 flex-wrap">
            <span>
              {mutation.error instanceof Error && mutation.error.message
                ? mutation.error.message
                : "The AI service is temporarily unavailable. Please try again in a moment."}
            </span>
            <Button variant="outline" size="sm" className="gap-2" onClick={handleRetry} data-testid="button-retry-analysis">
              <RefreshCw className="h-3.5 w-3.5" />
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {mutation.isPending && (
        <Card data-testid="card-analysis-loading">
          <CardContent className="pt-6 space-y-3">
            <Skeleton className="h-5 w-1/3" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-5/6" />
            <Skeleton className="h-24 w-full" />
          </CardContent>
        </Card>
      )}

      {mutation.isSuccess && mutation.data && (
        <CaptionAnalysisResult analysis={mutation.data} onCopyRevised={handleCopyRevised} />
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <History className="h-4 w-4 text-muted-foreground" />
            Similar past posts
          </CardTitle>
          <CardDescription>
            Found in-browser by comparing caption wording -- no data leaves your dataset for this comparison.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!dataset ? (
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <History className="h-6 w-6" />
                </EmptyMedia>
                <EmptyTitle>No dataset loaded</EmptyTitle>
                <EmptyDescription>
                  Upload a file or load the demo dataset to compare this caption against your historical posts.
                </EmptyDescription>
              </EmptyHeader>
              <Button className="gap-2" onClick={() => navigate("/upload")} data-testid="button-go-upload">
                <Upload className="h-4 w-4" />
                Go to Upload Data
              </Button>
            </Empty>
          ) : !hasCaptionedPosts ? (
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <History className="h-6 w-6" />
                </EmptyMedia>
                <EmptyTitle>No captions in this dataset</EmptyTitle>
                <EmptyDescription>
                  Your loaded dataset doesn't include a caption column, so there's nothing to compare against.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : caption.trim().length === 0 ? (
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <MessageSquareText className="h-6 w-6" />
                </EmptyMedia>
                <EmptyTitle>Start typing a caption</EmptyTitle>
                <EmptyDescription>Similar historical posts will appear here as you type.</EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : !similarity.available ? (
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <History className="h-6 w-6" />
                </EmptyMedia>
                <EmptyTitle>No similar posts found</EmptyTitle>
                <EmptyDescription>
                  None of your historical captions share enough wording with this draft to compare.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <div className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-3">
                <Card className="bg-muted/40">
                  <CardContent className="pt-4 pb-4">
                    <div className="text-xs text-muted-foreground">Avg. engagement rate of similar posts</div>
                    <div className="text-xl font-semibold tabular-nums mt-1">
                      {formatPercent(similarity.avgEngagementRateOfSimilar)}
                    </div>
                  </CardContent>
                </Card>
                <Card className="bg-muted/40">
                  <CardContent className="pt-4 pb-4">
                    <div className="text-xs text-muted-foreground">Avg. total engagement of similar posts</div>
                    <div className="text-xl font-semibold tabular-nums mt-1">
                      {similarity.avgTotalEngagementOfSimilar != null
                        ? formatNumber(Math.round(similarity.avgTotalEngagementOfSimilar))
                        : "--"}
                    </div>
                  </CardContent>
                </Card>
              </div>

              <ol className="space-y-2">
                {similarity.similarPosts.map((s, i) => (
                  <SimilarPostRow key={`${s.post.postId ?? s.post.sourceRowIndex}-${i}`} similarPost={s} rank={i} />
                ))}
              </ol>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function FieldWithChips({
  id,
  label,
  placeholder,
  value,
  onChange,
  suggestions,
  testId,
}: {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
  suggestions: string[];
  testId: string;
}) {
  const chips = suggestions.slice(0, 6);
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        data-testid={testId}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {chips.length > 0 && (
        <div className="flex flex-wrap gap-1 pt-0.5">
          {chips.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => onChange(chip)}
              className="text-[11px] rounded-full border border-border px-2 py-0.5 text-muted-foreground hover-elevate"
              data-testid={`chip-${testId}-${chip.toLowerCase().replace(/\s+/g, "-")}`}
            >
              {chip}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function SimilarPostRow({ similarPost, rank }: { similarPost: SimilarPost; rank: number }) {
  const { post, similarity, totalEngagement, engagementRate } = similarPost;
  return (
    <li
      className="rounded-md border border-border px-3 py-2.5 flex items-start gap-3"
      data-testid={`row-similar-post-${rank}`}
    >
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium mt-0.5">
        {rank + 1}
      </span>
      <div className="min-w-0 flex-1 space-y-1">
        <p className="text-sm truncate">{post.caption}</p>
        <div className="flex items-center gap-1.5 flex-wrap">
          {post.platform && (
            <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
              {post.platform}
            </Badge>
          )}
          {post.contentCategory && (
            <Badge variant="outline" className="text-[10px] px-1.5 py-0">
              {post.contentCategory}
            </Badge>
          )}
          {post.postDate && <span className="text-[10px] text-muted-foreground">{post.postDate}</span>}
        </div>
      </div>
      <div className="shrink-0 text-right space-y-0.5">
        <div className="text-xs font-medium tabular-nums">{formatNumber(totalEngagement)} engagement</div>
        <div className="text-[11px] text-muted-foreground tabular-nums">
          {formatPercent(engagementRate)} rate
        </div>
        <div className="text-[11px] text-muted-foreground tabular-nums">
          {Math.round(similarity * 100)}% similar
        </div>
      </div>
    </li>
  );
}

function CaptionAnalysisResult({
  analysis,
  onCopyRevised,
}: {
  analysis: CaptionAnalysis;
  onCopyRevised: () => void;
}) {
  const levelMeta = PERFORMANCE_LEVEL_META[analysis.predictedPerformanceLevel];

  return (
    <div className="space-y-4" data-testid="card-analysis-result">
      <Alert>
        <BadgeCheck className="h-4 w-4" />
        <AlertTitle>This is an estimate, not a guarantee</AlertTitle>
        <AlertDescription>
          Predictions are generated by AI from caption wording alone -- actual performance depends on timing,
          audience, and factors outside the text itself.
        </AlertDescription>
      </Alert>

      <div className="grid sm:grid-cols-3 gap-4">
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-medium text-muted-foreground">Predicted performance</div>
                <Badge className={`mt-1.5 border ${levelMeta.className}`} variant="outline" data-testid="badge-performance-level">
                  {levelMeta.label}
                </Badge>
              </div>
              <Gauge className="h-8 w-8 text-muted-foreground/50" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="text-xs font-medium text-muted-foreground">Predicted category</div>
            <div className="mt-1.5 text-sm font-medium">{analysis.predictedCategory ?? "Not determined"}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="text-xs font-medium text-muted-foreground">Predicted purpose</div>
            <div className="mt-1.5 text-sm font-medium">{analysis.predictedPurpose ?? "Not determined"}</div>
          </CardContent>
        </Card>
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm flex items-center gap-2">
              <ThumbsUp className="h-4 w-4 text-emerald-600" />
              Strengths
            </CardTitle>
          </CardHeader>
          <CardContent>
            {analysis.strengths.length === 0 ? (
              <p className="text-sm text-muted-foreground">No specific strengths identified.</p>
            ) : (
              <ul className="space-y-1.5 text-sm list-disc pl-4">
                {analysis.strengths.map((s, i) => (
                  <li key={i} data-testid={`text-strength-${i}`}>{s}</li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm flex items-center gap-2">
              <ThumbsDown className="h-4 w-4 text-red-600" />
              Weaknesses
            </CardTitle>
          </CardHeader>
          <CardContent>
            {analysis.weaknesses.length === 0 ? (
              <p className="text-sm text-muted-foreground">No specific weaknesses identified.</p>
            ) : (
              <ul className="space-y-1.5 text-sm list-disc pl-4">
                {analysis.weaknesses.map((w, i) => (
                  <li key={i} data-testid={`text-weakness-${i}`}>{w}</li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm flex items-center gap-2">
            <ListChecks className="h-4 w-4 text-muted-foreground" />
            Recommendations
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid sm:grid-cols-3 gap-3 text-sm">
            <div>
              <div className="text-xs text-muted-foreground mb-1">Hook</div>
              <p>{analysis.recommendedHook}</p>
            </div>
            <div>
              <div className="text-xs text-muted-foreground mb-1">Call to action</div>
              <p>{analysis.recommendedCta}</p>
            </div>
            <div>
              <div className="text-xs text-muted-foreground mb-1">Length</div>
              <p>{analysis.recommendedLength}</p>
            </div>
          </div>
          {analysis.platformTips.length > 0 && (
            <div>
              <div className="text-xs text-muted-foreground mb-1.5 flex items-center gap-1.5">
                <Lightbulb className="h-3.5 w-3.5" />
                Platform tips
              </div>
              <ul className="space-y-1 text-sm list-disc pl-4">
                {analysis.platformTips.map((t, i) => (
                  <li key={i} data-testid={`text-platform-tip-${i}`}>{t}</li>
                ))}
              </ul>
            </div>
          )}
          {analysis.suggestedHashtags.length > 0 && (
            <div>
              <div className="text-xs text-muted-foreground mb-1.5 flex items-center gap-1.5">
                <Hash className="h-3.5 w-3.5" />
                Suggested hashtags
              </div>
              <div className="flex flex-wrap gap-1.5">
                {analysis.suggestedHashtags.map((tag, i) => (
                  <Badge key={i} variant="secondary" data-testid={`badge-hashtag-${i}`}>
                    {tag.startsWith("#") ? tag : `#${tag}`}
                  </Badge>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-3">
            <CardTitle className="text-sm flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-primary" />
              Revised caption
            </CardTitle>
            <Button variant="outline" size="sm" className="gap-1.5" onClick={onCopyRevised} data-testid="button-copy-revised">
              <Copy className="h-3.5 w-3.5" />
              Copy
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm whitespace-pre-wrap rounded-md border border-border bg-muted/30 p-3" data-testid="text-revised-caption">
            {analysis.revisedCaption}
          </p>
          <div>
            <div className="text-xs text-muted-foreground mb-1">Why this works better</div>
            <p className="text-sm text-muted-foreground">{analysis.explanation}</p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
