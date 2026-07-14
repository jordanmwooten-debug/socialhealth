// Export helpers: CSV/Excel export with dated, sanitized file names.
import Papa from "papaparse";
import * as XLSX from "xlsx";
import { saveAs } from "file-saver";
import type { CleanedPost, DataQualityReport } from "./types";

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
