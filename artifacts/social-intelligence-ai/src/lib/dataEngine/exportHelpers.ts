// Export helpers: CSV/Excel export with dated, sanitized file names.
import Papa from "papaparse";
import * as XLSX from "xlsx";
import { saveAs } from "file-saver";
import type { CleanedPost, DataQualityReport } from "./types";
import type { CalendarPost } from "./strategyEngine";
import type { CategoryStats } from "./categoryAnalysis";
import type { GroupPerformance } from "./dashboardMetrics";
import type { AggregateMetrics } from "./metrics";
import type { ContentStrategy } from "@workspace/api-client-react";

function datedFileName(baseName: string, extension: string): string {
  const safeBase = baseName.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 100) || "export";
  const date = new Date().toISOString().slice(0, 10);
  return `${safeBase}_${date}.${extension}`;
}

export function exportPostsToCsv(posts: CleanedPost[], baseName = "social_intelligence_export"): void {
  const csv = Papa.unparse(posts);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  saveAs(blob, datedFileName(baseName, "csv"));
}

export function exportPostsToExcel(posts: CleanedPost[], baseName = "social_intelligence_export"): void {
  const worksheet = XLSX.utils.json_to_sheet(posts);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Posts");
  const arrayBuffer = XLSX.write(workbook, { bookType: "xlsx", type: "array" });
  const blob = new Blob([arrayBuffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  saveAs(blob, datedFileName(baseName, "xlsx"));
}

/** Builds a human-readable text report describing data quality findings. */
export function buildDataQualityReportText(report: DataQualityReport, fileName: string): string {
  const lines: string[] = [];
  lines.push("Social Intelligence AI -- Data Quality Report");
  lines.push(`File: ${fileName}`);
  lines.push(`Generated: ${report.generatedAt}`);
  lines.push("");
  lines.push(`Total rows processed: ${report.totalRows}`);
  lines.push(`Duplicate rows flagged: ${report.duplicateRowCount}`);
  lines.push(`Invalid dates found: ${report.invalidDateCount}`);
  lines.push(`Invalid metric values found: ${report.invalidMetricCount}`);
  lines.push("");
  lines.push("Included columns:");
  lines.push(report.includedColumns.length > 0 ? report.includedColumns.join(", ") : "(none)");
  lines.push("");
  lines.push("Missing columns (not mapped):");
  lines.push(report.missingColumns.length > 0 ? report.missingColumns.join(", ") : "(none)");
  lines.push("");
  lines.push("Missing values by column:");
  for (const [col, count] of Object.entries(report.missingValuesByColumn)) {
    if (count > 0) lines.push(`  - ${col}: ${count}`);
  }
  lines.push("");
  lines.push("Cleaning actions performed:");
  for (const action of report.cleaningActions) {
    lines.push(`  - ${action}`);
  }
  return lines.join("\n");
}

export function exportDataQualityReport(report: DataQualityReport, fileName: string): void {
  const text = buildDataQualityReportText(report, fileName);
  const blob = new Blob([text], { type: "text/plain;charset=utf-8;" });
  saveAs(blob, datedFileName("data_quality_report", "txt"));
}

// ---------------------------------------------------------------------------
// Monthly content calendar export (CSV / Excel)
// ---------------------------------------------------------------------------

function toCalendarRecord(entry: CalendarPost) {
  return {
    Date: entry.date,
    Time: entry.time,
    Platform: entry.platform,
    Category: entry.category,
    Goal: entry.goal,
    "Caption concept": entry.captionConcept,
    "Call to action": entry.cta,
    Status: entry.status,
  };
}

export function exportCalendarToCsv(entries: CalendarPost[], baseName = "content_calendar"): void {
  const csv = Papa.unparse(entries.map(toCalendarRecord));
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  saveAs(blob, datedFileName(baseName, "csv"));
}

export function exportCalendarToExcel(entries: CalendarPost[], baseName = "content_calendar"): void {
  const worksheet = XLSX.utils.json_to_sheet(entries.map(toCalendarRecord));
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Content Calendar");
  const arrayBuffer = XLSX.write(workbook, { bookType: "xlsx", type: "array" });
  const blob = new Blob([arrayBuffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  saveAs(blob, datedFileName(baseName, "xlsx"));
}

// ---------------------------------------------------------------------------
// AI Monthly Report export (HTML, plus PDF via print-to-PDF)
// ---------------------------------------------------------------------------

export interface MonthlyReportData {
  periodLabel: string;
  generatedAt: string;
  /** Optional organization name from Settings' "default organization name", shown as a report subtitle. */
  orgName?: string | null;
  keyMetrics: { label: string; value: string }[];
  topPosts: { captionExcerpt: string; category: string | null; platform: string | null; engagementRatePct: string }[];
  categoryInsights: string[];
  platformInsights: { platform: string; postCount: number; avgEngagementRatePct: string }[];
  postingTimeInsights: { day: string; postCount: number; avgEngagementRatePct: string }[] | null;
  contentGaps: string[];
  nextSteps: string[];
  executiveSummary: string | null;
  keyWins: string[];
  areasForImprovement: string[];
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function listHtml(items: string[]): string {
  if (items.length === 0) return "<p class='muted'>None identified.</p>";
  return `<ul>${items.map((i) => `<li>${escapeHtml(i)}</li>`).join("")}</ul>`;
}

export function buildMonthlyReportHtml(report: MonthlyReportData): string {
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<title>Monthly Performance Report -- ${escapeHtml(report.periodLabel)}</title>
<style>
  body { font-family: -apple-system, Segoe UI, Roboto, sans-serif; color: #1a1a2e; max-width: 800px; margin: 40px auto; padding: 0 20px; line-height: 1.5; }
  h1 { font-size: 24px; margin-bottom: 4px; }
  h2 { font-size: 16px; margin-top: 32px; border-bottom: 1px solid #e2e2ea; padding-bottom: 6px; }
  .muted { color: #6b6b7a; font-size: 13px; }
  .metrics { display: flex; flex-wrap: wrap; gap: 16px; margin-top: 12px; }
  .metric { border: 1px solid #e2e2ea; border-radius: 8px; padding: 12px 16px; min-width: 140px; }
  .metric .label { font-size: 11px; color: #6b6b7a; text-transform: uppercase; letter-spacing: 0.03em; }
  .metric .value { font-size: 20px; font-weight: 600; margin-top: 2px; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 13px; }
  th, td { text-align: left; padding: 6px 8px; border-bottom: 1px solid #e2e2ea; }
  ul { margin: 8px 0; padding-left: 20px; }
  .badge { display: inline-block; background: #ede9fe; color: #5b21b6; border-radius: 999px; padding: 2px 10px; font-size: 11px; margin-top: 8px; }
</style>
</head>
<body>
  <h1>Monthly Performance Report</h1>
  ${report.orgName ? `<p class="muted">Prepared for ${escapeHtml(report.orgName)}</p>` : ""}
  <p class="muted">${escapeHtml(report.periodLabel)} -- generated ${escapeHtml(report.generatedAt)}</p>

  ${
    report.executiveSummary
      ? `<h2>AI Executive Summary</h2><span class="badge">AI-generated</span><p>${escapeHtml(report.executiveSummary)}</p>`
      : `<h2>AI Executive Summary</h2><p class="muted">Not generated for this report.</p>`
  }

  <h2>Key Metrics</h2>
  <div class="metrics">
    ${report.keyMetrics
      .map((m) => `<div class="metric"><div class="label">${escapeHtml(m.label)}</div><div class="value">${escapeHtml(m.value)}</div></div>`)
      .join("")}
  </div>

  <h2>Top-Performing Posts</h2>
  ${
    report.topPosts.length === 0
      ? "<p class='muted'>No posts with enough data to rank.</p>"
      : `<table><thead><tr><th>Caption</th><th>Category</th><th>Platform</th><th>Engagement rate</th></tr></thead><tbody>${report.topPosts
          .map(
            (p) =>
              `<tr><td>${escapeHtml(p.captionExcerpt)}</td><td>${escapeHtml(p.category ?? "--")}</td><td>${escapeHtml(p.platform ?? "--")}</td><td>${escapeHtml(p.engagementRatePct)}</td></tr>`,
          )
          .join("")}</tbody></table>`
  }

  <h2>Category Insights</h2>
  ${listHtml(report.categoryInsights)}

  <h2>Platform Insights</h2>
  ${
    report.platformInsights.length === 0
      ? "<p class='muted'>No platform data available.</p>"
      : `<table><thead><tr><th>Platform</th><th>Posts</th><th>Avg. engagement rate</th></tr></thead><tbody>${report.platformInsights
          .map((p) => `<tr><td>${escapeHtml(p.platform)}</td><td>${p.postCount}</td><td>${escapeHtml(p.avgEngagementRatePct)}</td></tr>`)
          .join("")}</tbody></table>`
  }

  <h2>Posting-Time Insights</h2>
  ${
    !report.postingTimeInsights
      ? "<p class='muted'>Not enough dated posts to analyze posting times.</p>"
      : `<table><thead><tr><th>Day</th><th>Posts</th><th>Avg. engagement rate</th></tr></thead><tbody>${report.postingTimeInsights
          .map((p) => `<tr><td>${escapeHtml(p.day)}</td><td>${p.postCount}</td><td>${escapeHtml(p.avgEngagementRatePct)}</td></tr>`)
          .join("")}</tbody></table>`
  }

  <h2>Content Gaps</h2>
  ${listHtml(report.contentGaps)}

  ${report.keyWins.length > 0 ? `<h2>Key Wins</h2><span class="badge">AI-generated</span>${listHtml(report.keyWins)}` : ""}
  ${report.areasForImprovement.length > 0 ? `<h2>Areas for Improvement</h2><span class="badge">AI-generated</span>${listHtml(report.areasForImprovement)}` : ""}

  <h2>Recommended Next Steps</h2>
  ${listHtml(report.nextSteps)}
</body>
</html>`;
}

export function exportMonthlyReportHtml(report: MonthlyReportData, baseName = "monthly_report"): void {
  const html = buildMonthlyReportHtml(report);
  const blob = new Blob([html], { type: "text/html;charset=utf-8;" });
  saveAs(blob, datedFileName(baseName, "html"));
}

/** Opens the report in a new tab and triggers the browser's print dialog, so the user can "Save as PDF". */
export function exportMonthlyReportPdf(report: MonthlyReportData): void {
  const html = buildMonthlyReportHtml(report);
  const printWindow = window.open("", "_blank");
  if (!printWindow) return;
  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();
  printWindow.onload = () => {
    printWindow.focus();
    printWindow.print();
  };
}

// ---------------------------------------------------------------------------
// Content category summary export (CSV / Excel) -- Export Center
// ---------------------------------------------------------------------------

function toCategorySummaryRecord(stat: CategoryStats) {
  return {
    Category: stat.name,
    Posts: stat.postCount,
    "Share of posts": `${(stat.pctOfPosts * 100).toFixed(1)}%`,
    "Total engagement": stat.totalEngagement,
    "Avg. engagement": stat.avgEngagement ?? "",
    "Median engagement": stat.medianEngagement ?? "",
    "Avg. engagement rate": stat.avgEngagementRate != null ? `${(stat.avgEngagementRate * 100).toFixed(2)}%` : "",
    "Share of total engagement": `${(stat.pctOfTotalEngagement * 100).toFixed(1)}%`,
    Trend: stat.trend ?? "",
  };
}

export function exportCategorySummaryToCsv(stats: CategoryStats[], baseName = "content_category_summary"): void {
  const csv = Papa.unparse(stats.map(toCategorySummaryRecord));
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  saveAs(blob, datedFileName(baseName, "csv"));
}

export function exportCategorySummaryToExcel(stats: CategoryStats[], baseName = "content_category_summary"): void {
  const worksheet = XLSX.utils.json_to_sheet(stats.map(toCategorySummaryRecord));
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Category Summary");
  const arrayBuffer = XLSX.write(workbook, { bookType: "xlsx", type: "array" });
  const blob = new Blob([arrayBuffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  saveAs(blob, datedFileName(baseName, "xlsx"));
}

// ---------------------------------------------------------------------------
// Performance summary export (CSV) -- overall metrics plus a per-platform
// breakdown, for a quick-glance download from the Export Center.
// ---------------------------------------------------------------------------

export function buildPerformanceSummaryText(agg: AggregateMetrics, byPlatform: GroupPerformance[]): string {
  const lines: string[] = [];
  lines.push("Social Intelligence AI -- Performance Summary");
  lines.push(`Generated: ${new Date().toLocaleString()}`);
  lines.push("");
  lines.push(`Total posts: ${agg.postCount}`);
  lines.push(`Total engagement: ${agg.totalEngagement}`);
  lines.push(`Avg. engagement per post: ${agg.avgEngagementPerPost?.toFixed(1) ?? "--"}`);
  lines.push(`Avg. engagement rate: ${agg.avgEngagementRate != null ? `${(agg.avgEngagementRate * 100).toFixed(2)}%` : "--"}`);
  lines.push(`Total reach: ${agg.totalReach}`);
  lines.push(`Total impressions: ${agg.totalImpressions}`);
  lines.push("");
  lines.push("By platform:");
  if (byPlatform.length === 0) {
    lines.push("  (no platform data available)");
  } else {
    for (const p of byPlatform) {
      lines.push(
        `  - ${p.name}: ${p.postCount} posts, ${p.totalEngagement} total engagement, ${
          p.avgEngagementRate != null ? `${(p.avgEngagementRate * 100).toFixed(2)}%` : "--"
        } avg. engagement rate`,
      );
    }
  }
  return lines.join("\n");
}

export function exportPerformanceSummary(
  agg: AggregateMetrics,
  byPlatform: GroupPerformance[],
  baseName = "performance_summary",
): void {
  const text = buildPerformanceSummaryText(agg, byPlatform);
  const blob = new Blob([text], { type: "text/plain;charset=utf-8;" });
  saveAs(blob, datedFileName(baseName, "txt"));
}

// ---------------------------------------------------------------------------
// AI content strategy export (TXT) -- the generated strategy (summary,
// recommended categories, risks), separate from the calendar it produced.
// ---------------------------------------------------------------------------

export function buildContentStrategyReportText(strategy: ContentStrategy, generatedAt: string): string {
  const lines: string[] = [];
  lines.push("Social Intelligence AI -- AI Content Strategy");
  lines.push(`Generated: ${generatedAt}`);
  lines.push("");
  lines.push("Summary:");
  lines.push(strategy.summary);
  lines.push("");
  lines.push("Recommended categories:");
  if (strategy.recommendedCategories.length === 0) {
    lines.push("  (none)");
  } else {
    for (const rec of strategy.recommendedCategories) {
      lines.push(`  - ${rec.category} (${rec.targetFrequency}): ${rec.rationale}`);
    }
  }
  lines.push("");
  lines.push(`Content calendar: ${strategy.contentCalendar.length} planned post(s) -- see the Content Calendar export for full detail.`);
  lines.push("");
  lines.push("Risks:");
  if (strategy.risks.length === 0) {
    lines.push("  (none identified)");
  } else {
    for (const risk of strategy.risks) lines.push(`  - ${risk}`);
  }
  return lines.join("\n");
}

export function exportContentStrategyReport(
  strategy: ContentStrategy,
  generatedAt: string,
  baseName = "ai_content_strategy",
): void {
  const text = buildContentStrategyReportText(strategy, generatedAt);
  const blob = new Blob([text], { type: "text/plain;charset=utf-8;" });
  saveAs(blob, datedFileName(baseName, "txt"));
}
