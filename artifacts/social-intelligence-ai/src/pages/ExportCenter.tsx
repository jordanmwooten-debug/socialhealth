import { useMemo } from "react";
import { useLocation } from "wouter";
import {
  BarChart3,
  Calendar,
  Download,
  FileSpreadsheet,
  FileText,
  LayoutGrid,
  ShieldCheck,
  Sparkles,
  Target,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { useDataset } from "@/lib/dataEngine/DatasetContext";
import { buildCategoryAnalysis } from "@/lib/dataEngine/categoryAnalysis";
import { aggregateMetrics } from "@/lib/dataEngine/metrics";
import { buildGroupPerformance } from "@/lib/dataEngine/dashboardMetrics";
import {
  loadCalendarFromStorage,
  loadReportFromStorage,
  loadStrategyFromStorage,
} from "@/lib/dataEngine/storage";
import { loadSettings } from "@/lib/dataEngine/settings";
import {
  buildMonthlyReportData,
  buildTopPostsForReport,
  buildPlatformInsights,
  buildPostingTimeInsights,
} from "@/lib/dataEngine/strategyEngine";
import {
  exportPostsToCsv,
  exportPostsToExcel,
  exportDataQualityReport,
  exportCategorySummaryToCsv,
  exportCategorySummaryToExcel,
  exportPerformanceSummary,
  exportCalendarToCsv,
  exportCalendarToExcel,
  exportContentStrategyReport,
  exportMonthlyReportHtml,
  exportMonthlyReportPdf,
} from "@/lib/dataEngine/exportHelpers";

interface ExportItem {
  key: string;
  title: string;
  description: string;
  icon: typeof Download;
  available: boolean;
  unavailableReason?: string;
  actions: { label: string; onClick: () => void }[];
}

function ExportRow({ item }: { item: ExportItem }) {
  const Icon = item.icon;
  return (
    <Card data-testid={`export-item-${item.key}`}>
      <CardContent className="flex flex-col sm:flex-row sm:items-center gap-4 py-5">
        <div className="flex items-start gap-3 flex-1 min-w-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted">
            <Icon className="h-5 w-5 text-muted-foreground" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-medium text-sm">{item.title}</h3>
              {!item.available && (
                <Badge variant="secondary" className="text-[10px]">
                  Not available yet
                </Badge>
              )}
            </div>
            <p className="text-sm text-muted-foreground mt-0.5">
              {item.available ? item.description : item.unavailableReason ?? item.description}
            </p>
          </div>
        </div>
        <div className="flex gap-2 shrink-0 flex-wrap sm:justify-end">
          {item.actions.map((action) => (
            <Button
              key={action.label}
              size="sm"
              variant="outline"
              className="gap-1.5"
              disabled={!item.available}
              onClick={action.onClick}
              data-testid={`button-export-${item.key}-${action.label.toLowerCase().replace(/\s+/g, "-")}`}
            >
              <Download className="h-3.5 w-3.5" />
              {action.label}
            </Button>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

export default function ExportCenterPage() {
  const [, navigate] = useLocation();
  const { dataset } = useDataset();
  const posts = useMemo(() => dataset?.cleanedPosts ?? [], [dataset]);
  const categoryAnalysis = useMemo(() => buildCategoryAnalysis(posts), [posts]);
  const agg = useMemo(() => aggregateMetrics(posts), [posts]);
  const byPlatform = useMemo(() => buildGroupPerformance(posts, (p) => p.platform), [posts]);

  const storedCalendar = loadCalendarFromStorage();
  const storedStrategy = loadStrategyFromStorage();
  const storedReport = loadReportFromStorage();

  if (!dataset) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8">
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <FileSpreadsheet className="h-6 w-6" />
            </EmptyMedia>
            <EmptyTitle>No dataset loaded</EmptyTitle>
            <EmptyDescription>
              Upload a file or load the demo dataset to unlock exports.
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

  const items: ExportItem[] = [
    {
      key: "cleaned-dataset",
      title: "Cleaned dataset",
      description: `${posts.length} standardized post${posts.length === 1 ? "" : "s"}, ready for spreadsheet analysis.`,
      icon: FileSpreadsheet,
      available: posts.length > 0,
      unavailableReason: "Upload a file or load the demo dataset first.",
      actions: [
        { label: "CSV", onClick: () => exportPostsToCsv(posts, "cleaned_dataset") },
        { label: "Excel", onClick: () => exportPostsToExcel(posts, "cleaned_dataset") },
      ],
    },
    {
      key: "classified-dataset",
      title: "Classified dataset",
      description: `${categoryAnalysis.totalCategorizedPosts} post${categoryAnalysis.totalCategorizedPosts === 1 ? "" : "s"} with content categories assigned.`,
      icon: LayoutGrid,
      available: categoryAnalysis.available,
      unavailableReason: "Assign content categories on the Content Categories page first.",
      actions: [
        { label: "CSV", onClick: () => exportPostsToCsv(posts, "classified_dataset") },
        { label: "Excel", onClick: () => exportPostsToExcel(posts, "classified_dataset") },
      ],
    },
    {
      key: "quality-report",
      title: "Data quality report",
      description: "Missing values, duplicates, and cleaning actions taken on your upload.",
      icon: ShieldCheck,
      available: !!dataset.qualityReport,
      actions: [
        { label: "Text", onClick: () => exportDataQualityReport(dataset.qualityReport, dataset.fileName) },
      ],
    },
    {
      key: "performance-summary",
      title: "Performance summary",
      description: "Overall engagement totals and a per-platform performance breakdown.",
      icon: BarChart3,
      available: posts.length > 0,
      unavailableReason: "Upload a file or load the demo dataset first.",
      actions: [{ label: "Text", onClick: () => exportPerformanceSummary(agg, byPlatform) }],
    },
    {
      key: "category-summary",
      title: "Content category summary",
      description: `Performance breakdown across ${categoryAnalysis.stats.length} categor${categoryAnalysis.stats.length === 1 ? "y" : "ies"}.`,
      icon: LayoutGrid,
      available: categoryAnalysis.available,
      unavailableReason: "Assign content categories on the Content Categories page first.",
      actions: [
        { label: "CSV", onClick: () => exportCategorySummaryToCsv(categoryAnalysis.stats) },
        { label: "Excel", onClick: () => exportCategorySummaryToExcel(categoryAnalysis.stats) },
      ],
    },
    {
      key: "content-calendar",
      title: "Monthly content calendar",
      description: storedCalendar
        ? `${storedCalendar.length} scheduled post${storedCalendar.length === 1 ? "" : "s"} from your last generated strategy.`
        : "A posting calendar generated from an AI content strategy.",
      icon: Calendar,
      available: !!storedCalendar && storedCalendar.length > 0,
      unavailableReason: "Generate a content strategy on the Content Strategy page first.",
      actions: [
        { label: "CSV", onClick: () => exportCalendarToCsv(storedCalendar ?? []) },
        { label: "Excel", onClick: () => exportCalendarToExcel(storedCalendar ?? []) },
      ],
    },
    {
      key: "ai-strategy",
      title: "AI content strategy",
      description: storedStrategy
        ? `Generated ${new Date(storedStrategy.generatedAt).toLocaleString()} -- summary, recommended categories, and risks.`
        : "The AI-generated strategy summary, recommended categories, and risks.",
      icon: Sparkles,
      available: !!storedStrategy,
      unavailableReason: "Generate a content strategy on the Content Strategy page first.",
      actions: [
        {
          label: "Text",
          onClick: () =>
            storedStrategy && exportContentStrategyReport(storedStrategy.strategy, storedStrategy.generatedAt),
        },
      ],
    },
    {
      key: "monthly-report",
      title: "Monthly performance report",
      description: storedReport
        ? `"${storedReport.periodLabel}" -- generated ${new Date(storedReport.generatedAt).toLocaleString()}.`
        : "A formatted report combining your metrics with the AI executive summary.",
      icon: FileText,
      available: posts.length > 0,
      unavailableReason: "Upload a file or load the demo dataset first.",
      actions: [
        {
          label: "HTML",
          onClick: () => {
            const data = buildMonthlyReportData({
              posts,
              periodLabel: storedReport?.periodLabel ?? "This period",
              orgName: loadSettings().defaultOrgName || null,
              summary: storedReport?.summary ?? null,
            });
            exportMonthlyReportHtml(data, `monthly_report_${storedReport?.periodLabel ?? "report"}`);
          },
        },
        {
          label: "PDF",
          onClick: () => {
            const data = buildMonthlyReportData({
              posts,
              periodLabel: storedReport?.periodLabel ?? "This period",
              orgName: loadSettings().defaultOrgName || null,
              summary: storedReport?.summary ?? null,
            });
            exportMonthlyReportPdf(data);
          },
        },
      ],
    },
  ];

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Export Center</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Download every dataset, report, and AI output your workflow has produced, in one place.
        </p>
      </div>

      <div className="space-y-3">
        {items.map((item) => (
          <ExportRow key={item.key} item={item} />
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">A note on what's included</CardTitle>
          <CardDescription>
            Exports reflect what's currently loaded and generated in this browser. Items marked "Not available
            yet" become downloadable once you complete the corresponding step -- classify posts on Content
            Categories, or generate a strategy and report on Content Strategy.
          </CardDescription>
        </CardHeader>
      </Card>
    </div>
  );
}
