import { AlertTriangle, BadgeCheck, CalendarDays, Lightbulb, ListChecks, Sparkles, ThumbsDown, ThumbsUp, TrendingDown } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { RefreshCw } from "lucide-react";
import type { ContentStrategy } from "@workspace/api-client-react";
import type {
  RecommendedCategoryMixEntry,
  RecommendedPlatformMixEntry,
  RecommendedPostingDays,
} from "@/lib/dataEngine/strategyEngine";

function DataBadge() {
  return (
    <Badge variant="outline" className="text-[10px] px-1.5 py-0 gap-1 border-emerald-500/30 text-emerald-700 dark:text-emerald-400">
      <BadgeCheck className="h-3 w-3" /> Data-supported
    </Badge>
  );
}

function AiBadge() {
  return (
    <Badge variant="outline" className="text-[10px] px-1.5 py-0 gap-1 border-indigo-500/30 text-indigo-700 dark:text-indigo-400">
      <Sparkles className="h-3 w-3" /> General AI suggestion
    </Badge>
  );
}

export function StrategyLoading() {
  return (
    <Card data-testid="card-strategy-loading">
      <CardContent className="pt-6 space-y-3">
        <Skeleton className="h-5 w-1/3" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-5/6" />
        <Skeleton className="h-24 w-full" />
      </CardContent>
    </Card>
  );
}

export function StrategyError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <Alert variant="destructive" data-testid="alert-strategy-error">
      <AlertTriangle className="h-4 w-4" />
      <AlertTitle>Couldn't generate a strategy</AlertTitle>
      <AlertDescription className="flex items-center justify-between gap-3 flex-wrap">
        <span>{message}</span>
        <Button variant="outline" size="sm" className="gap-2" onClick={onRetry} data-testid="button-retry-strategy">
          <RefreshCw className="h-3.5 w-3.5" />
          Try again
        </Button>
      </AlertDescription>
    </Alert>
  );
}

interface StrategyResultsProps {
  strategy: ContentStrategy;
  postsPerCategory: RecommendedCategoryMixEntry[];
  platformMix: RecommendedPlatformMixEntry[];
  postingDays: RecommendedPostingDays;
  highPerformingThemes: string[];
  underperformingPatterns: string[];
  contentGaps: string[];
  suggestedCtas: string[];
  suggestedExperiments: string[];
  metricsToMonitor: string[];
  postIdeas: string[];
}

function formatPct(pct: number): string {
  return `${Math.round(pct * 100)}%`;
}

export function StrategyResults({
  strategy,
  postsPerCategory,
  platformMix,
  postingDays,
  highPerformingThemes,
  underperformingPatterns,
  contentGaps,
  suggestedCtas,
  suggestedExperiments,
  metricsToMonitor,
  postIdeas,
}: StrategyResultsProps) {
  return (
    <div className="space-y-4" data-testid="card-strategy-results">
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <CardTitle className="text-base">Executive summary</CardTitle>
            <AiBadge />
          </div>
        </CardHeader>
        <CardContent>
          <p className="text-sm" data-testid="text-executive-summary">{strategy.summary}</p>
        </CardContent>
      </Card>

      <div className="grid sm:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <CardTitle className="text-sm">Recommended content mix &amp; posts per category</CardTitle>
              <AiBadge />
            </div>
            <CardDescription>Category rationale from the AI; post counts reflect the generated calendar.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {strategy.recommendedCategories.map((rec, i) => {
              const mix = postsPerCategory.find((p) => p.category === rec.category);
              return (
                <div key={i} className="rounded-md border border-border p-2.5 space-y-1" data-testid={`row-recommended-category-${i}`}>
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-sm font-medium">{rec.category}</span>
                    <div className="flex items-center gap-1.5">
                      <Badge variant="secondary" className="text-[10px] px-1.5 py-0">{rec.targetFrequency}</Badge>
                      {mix && <Badge variant="outline" className="text-[10px] px-1.5 py-0">{mix.postCount} posts ({formatPct(mix.pct)})</Badge>}
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">{rec.rationale}</p>
                </div>
              );
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <CardTitle className="text-sm">Recommended platform mix</CardTitle>
              <AiBadge />
            </div>
            <CardDescription>Derived from how the generated calendar allocates platforms.</CardDescription>
          </CardHeader>
          <CardContent>
            {platformMix.length === 0 ? (
              <p className="text-sm text-muted-foreground">No platform breakdown available for this calendar.</p>
            ) : (
              <ul className="space-y-2">
                {platformMix.map((p) => (
                  <li key={p.platform} className="flex items-center justify-between text-sm" data-testid={`row-platform-mix-${p.platform.toLowerCase()}`}>
                    <span>{p.platform}</span>
                    <span className="text-muted-foreground tabular-nums">{p.postCount} posts ({formatPct(p.pct)})</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-muted-foreground" />
              Recommended posting days
            </CardTitle>
            <DataBadge />
          </div>
        </CardHeader>
        <CardContent>
          {postingDays.available ? (
            <div className="flex items-center gap-2 flex-wrap">
              {postingDays.days.map((d) => (
                <Badge key={d} data-testid={`badge-posting-day-${d.toLowerCase()}`}>{d}</Badge>
              ))}
              <span className="text-xs text-muted-foreground ml-1">{postingDays.reason}</span>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">{postingDays.reason}</p>
          )}
          <p className="text-xs text-muted-foreground mt-2">
            Posting times aren't recommended -- this dataset only tracks post dates, not times of day.
          </p>
        </CardContent>
      </Card>

      <div className="grid sm:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <CardTitle className="text-sm flex items-center gap-2">
                <ThumbsUp className="h-4 w-4 text-emerald-600" />
                High-performing themes to repeat
              </CardTitle>
              <DataBadge />
            </div>
          </CardHeader>
          <CardContent>
            {highPerformingThemes.length === 0 ? (
              <p className="text-sm text-muted-foreground">Not enough category history yet to call out a clear winner.</p>
            ) : (
              <ul className="space-y-1.5 text-sm list-disc pl-4">
                {highPerformingThemes.map((t, i) => <li key={i} data-testid={`text-high-performing-${i}`}>{t}</li>)}
              </ul>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <CardTitle className="text-sm flex items-center gap-2">
                <ThumbsDown className="h-4 w-4 text-red-600" />
                Underperforming patterns to avoid
              </CardTitle>
              <DataBadge />
            </div>
          </CardHeader>
          <CardContent>
            {underperformingPatterns.length === 0 ? (
              <p className="text-sm text-muted-foreground">No clear underperforming pattern detected yet.</p>
            ) : (
              <ul className="space-y-1.5 text-sm list-disc pl-4">
                {underperformingPatterns.map((t, i) => <li key={i} data-testid={`text-underperforming-${i}`}>{t}</li>)}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <CardTitle className="text-sm">Content gaps</CardTitle>
            <DataBadge />
          </div>
          <CardDescription>Required categories with little or no track record in your data.</CardDescription>
        </CardHeader>
        <CardContent>
          {contentGaps.length === 0 ? (
            <p className="text-sm text-muted-foreground">No gaps -- your required categories all have historical data.</p>
          ) : (
            <ul className="space-y-1.5 text-sm list-disc pl-4">
              {contentGaps.map((g, i) => <li key={i} data-testid={`text-content-gap-${i}`}>{g}</li>)}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <Lightbulb className="h-4 w-4 text-muted-foreground" />
              Post ideas
            </CardTitle>
            <AiBadge />
          </div>
        </CardHeader>
        <CardContent>
          <ul className="space-y-1.5 text-sm list-disc pl-4">
            {postIdeas.map((idea, i) => <li key={i} data-testid={`text-post-idea-${i}`}>{idea}</li>)}
          </ul>
        </CardContent>
      </Card>

      <div className="grid sm:grid-cols-3 gap-4">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <CardTitle className="text-sm">Suggested calls to action</CardTitle>
              <AiBadge />
            </div>
          </CardHeader>
          <CardContent>
            <ul className="space-y-1.5 text-sm list-disc pl-4">
              {suggestedCtas.map((c, i) => <li key={i} data-testid={`text-suggested-cta-${i}`}>{c}</li>)}
            </ul>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <CardTitle className="text-sm">Suggested experiments</CardTitle>
              <AiBadge />
            </div>
          </CardHeader>
          <CardContent>
            <ul className="space-y-1.5 text-sm list-disc pl-4">
              {suggestedExperiments.map((e, i) => <li key={i} data-testid={`text-suggested-experiment-${i}`}>{e}</li>)}
            </ul>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <CardTitle className="text-sm flex items-center gap-2">
                <ListChecks className="h-4 w-4 text-muted-foreground" />
                Metrics to monitor
              </CardTitle>
              <DataBadge />
            </div>
          </CardHeader>
          <CardContent>
            <ul className="space-y-1.5 text-sm list-disc pl-4">
              {metricsToMonitor.map((m, i) => <li key={i} data-testid={`text-metric-to-monitor-${i}`}>{m}</li>)}
            </ul>
          </CardContent>
        </Card>
      </div>

      {strategy.risks.length > 0 && (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <CardTitle className="text-sm flex items-center gap-2">
                <TrendingDown className="h-4 w-4 text-amber-600" />
                Risks to watch
              </CardTitle>
              <AiBadge />
            </div>
          </CardHeader>
          <CardContent>
            <ul className="space-y-1.5 text-sm list-disc pl-4">
              {strategy.risks.map((r, i) => <li key={i} data-testid={`text-risk-${i}`}>{r}</li>)}
            </ul>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
