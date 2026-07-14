import { AlertTriangle, Award, Download, FileText, RefreshCw, Sparkles, TrendingUp } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import type { MonthlyReportSummary } from "@workspace/api-client-react";
import type {
  ReportPlatformInsight,
  ReportPostingTimeInsight,
  TopPostForReport,
} from "@/lib/dataEngine/strategyEngine";

function formatPercent(value: number | null): string {
  if (value == null) return "--";
  return `${(value * 100).toLocaleString(undefined, { maximumFractionDigits: 1 })}%`;
}

interface MonthlyReportViewProps {
  hasDataset: boolean;
  periodLabel: string;
  keyMetrics: { label: string; value: string }[];
  topPosts: TopPostForReport[];
  categoryInsightMessages: string[];
  platformInsights: ReportPlatformInsight[];
  postingTimeInsights: { available: boolean; points: ReportPostingTimeInsight[] };
  contentGaps: string[];
  nextSteps: string[];
  summary: MonthlyReportSummary | null;
  isPending: boolean;
  isError: boolean;
  errorMessage?: string;
  onGenerate: () => void;
  onRetry: () => void;
  onExportHtml: () => void;
  onExportPdf: () => void;
}

export function MonthlyReportView({
  hasDataset,
  periodLabel,
  keyMetrics,
  topPosts,
  categoryInsightMessages,
  platformInsights,
  postingTimeInsights,
  contentGaps,
  nextSteps,
  summary,
  isPending,
  isError,
  errorMessage,
  onGenerate,
  onRetry,
  onExportHtml,
  onExportPdf,
}: MonthlyReportViewProps) {
  if (!hasDataset) {
    return (
      <Card>
        <CardContent className="pt-6">
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <FileText className="h-6 w-6" />
              </EmptyMedia>
              <EmptyTitle>No dataset loaded</EmptyTitle>
              <EmptyDescription>Upload a file or load the demo dataset to build a monthly report.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <CardTitle className="text-base">AI Monthly Report -- {periodLabel}</CardTitle>
              <CardDescription>Performance summary plus an AI-written executive summary.</CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Button size="sm" className="gap-1.5" onClick={onGenerate} disabled={isPending} data-testid="button-generate-report">
                {isPending ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                {summary ? "Regenerate summary" : "Generate AI summary"}
              </Button>
              <Button variant="outline" size="sm" className="gap-1.5" onClick={onExportHtml} data-testid="button-export-report-html">
                <Download className="h-3.5 w-3.5" />
                HTML
              </Button>
              <Button variant="outline" size="sm" className="gap-1.5" onClick={onExportPdf} data-testid="button-export-report-pdf">
                <FileText className="h-3.5 w-3.5" />
                PDF
              </Button>
            </div>
          </div>
        </CardHeader>
      </Card>

      {isError && (
        <Alert variant="destructive" data-testid="alert-report-error">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Couldn't generate the AI summary</AlertTitle>
          <AlertDescription className="flex items-center justify-between gap-3 flex-wrap">
            <span>{errorMessage ?? "The AI service is temporarily unavailable. Please try again in a moment."}</span>
            <Button variant="outline" size="sm" className="gap-2" onClick={onRetry} data-testid="button-retry-report">
              <RefreshCw className="h-3.5 w-3.5" />
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {isPending && (
        <Card data-testid="card-report-loading">
          <CardContent className="pt-6 space-y-3">
            <Skeleton className="h-5 w-1/3" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-5/6" />
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Key metrics</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid sm:grid-cols-3 gap-3">
            {keyMetrics.map((m) => (
              <div key={m.label} className="rounded-md border border-border p-3" data-testid={`metric-report-${m.label.toLowerCase().replace(/\s+/g, "-")}`}>
                <div className="text-xs text-muted-foreground">{m.label}</div>
                <div className="text-lg font-semibold tabular-nums mt-0.5">{m.value}</div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {summary && (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <CardTitle className="text-sm">AI executive summary</CardTitle>
              <Badge variant="outline" className="text-[10px] px-1.5 py-0 gap-1 border-indigo-500/30 text-indigo-700 dark:text-indigo-400">
                <Sparkles className="h-3 w-3" /> AI-generated
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm" data-testid="text-report-executive-summary">{summary.executiveSummary}</p>
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <div className="text-xs font-medium text-muted-foreground mb-1.5 flex items-center gap-1.5">
                  <Award className="h-3.5 w-3.5" /> Key wins
                </div>
                <ul className="space-y-1 text-sm list-disc pl-4">
                  {summary.keyWins.map((w, i) => <li key={i} data-testid={`text-report-win-${i}`}>{w}</li>)}
                </ul>
              </div>
              <div>
                <div className="text-xs font-medium text-muted-foreground mb-1.5 flex items-center gap-1.5">
                  <TrendingUp className="h-3.5 w-3.5" /> Areas for improvement
                </div>
                <ul className="space-y-1 text-sm list-disc pl-4">
                  {summary.areasForImprovement.map((a, i) => <li key={i} data-testid={`text-report-improvement-${i}`}>{a}</li>)}
                </ul>
              </div>
            </div>
            <div>
              <div className="text-xs font-medium text-muted-foreground mb-1.5">Recommended next steps</div>
              <ul className="space-y-1 text-sm list-disc pl-4">
                {summary.recommendations.map((r, i) => <li key={i} data-testid={`text-report-recommendation-${i}`}>{r}</li>)}
              </ul>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Top-performing posts</CardTitle>
        </CardHeader>
        <CardContent>
          {topPosts.length === 0 ? (
            <p className="text-sm text-muted-foreground">No posts with enough reach data to rank.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Caption</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Platform</TableHead>
                  <TableHead className="text-right">Engagement rate</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {topPosts.map((p, i) => (
                  <TableRow key={i} data-testid={`row-report-top-post-${i}`}>
                    <TableCell className="max-w-xs truncate">{p.captionExcerpt}</TableCell>
                    <TableCell>{p.category ?? "--"}</TableCell>
                    <TableCell>{p.platform ?? "--"}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatPercent(p.engagementRate)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <div className="grid sm:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Category insights</CardTitle>
          </CardHeader>
          <CardContent>
            {categoryInsightMessages.length === 0 ? (
              <p className="text-sm text-muted-foreground">No notable category insights this period.</p>
            ) : (
              <ul className="space-y-1.5 text-sm list-disc pl-4">
                {categoryInsightMessages.map((m, i) => <li key={i} data-testid={`text-report-category-insight-${i}`}>{m}</li>)}
              </ul>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Platform insights</CardTitle>
          </CardHeader>
          <CardContent>
            {platformInsights.length === 0 ? (
              <p className="text-sm text-muted-foreground">No platform data available.</p>
            ) : (
              <ul className="space-y-1.5 text-sm">
                {platformInsights.map((p) => (
                  <li key={p.platform} className="flex items-center justify-between" data-testid={`row-report-platform-${p.platform.toLowerCase()}`}>
                    <span>{p.platform}</span>
                    <span className="text-muted-foreground tabular-nums">{p.postCount} posts, {formatPercent(p.avgEngagementRate)} avg rate</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Posting-time insights</CardTitle>
        </CardHeader>
        <CardContent>
          {!postingTimeInsights.available ? (
            <p className="text-sm text-muted-foreground">Not enough dated posts to analyze posting-time patterns.</p>
          ) : (
            <ul className="space-y-1.5 text-sm">
              {postingTimeInsights.points
                .filter((p) => p.postCount > 0)
                .map((p) => (
                  <li key={p.day} className="flex items-center justify-between" data-testid={`row-report-posting-time-${p.day.toLowerCase()}`}>
                    <span>{p.day}</span>
                    <span className="text-muted-foreground tabular-nums">{p.postCount} posts, {formatPercent(p.avgEngagementRate)} avg rate</span>
                  </li>
                ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Content gaps</CardTitle>
        </CardHeader>
        <CardContent>
          {contentGaps.length === 0 ? (
            <p className="text-sm text-muted-foreground">No gaps identified for this period.</p>
          ) : (
            <ul className="space-y-1.5 text-sm list-disc pl-4">
              {contentGaps.map((g, i) => <li key={i} data-testid={`text-report-gap-${i}`}>{g}</li>)}
            </ul>
          )}
        </CardContent>
      </Card>

      {!summary && nextSteps.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Recommended next steps</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-1.5 text-sm list-disc pl-4">
              {nextSteps.map((n, i) => <li key={i} data-testid={`text-report-next-step-${i}`}>{n}</li>)}
            </ul>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
