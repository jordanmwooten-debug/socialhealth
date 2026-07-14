import { useLocation } from "wouter";
import { AlertTriangle, CheckCircle2, Download, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useDataset } from "@/lib/dataEngine/DatasetContext";
import { exportDataQualityReport } from "@/lib/dataEngine/exportHelpers";
import { STANDARD_FIELD_LABELS } from "@/lib/dataEngine/types";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";

export default function DataQualityPage() {
  const [, navigate] = useLocation();
  const { dataset } = useDataset();

  if (!dataset) {
    return (
      <div className="max-w-3xl mx-auto px-6 py-16">
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <AlertTriangle className="h-6 w-6" />
            </EmptyMedia>
            <EmptyTitle>No dataset loaded</EmptyTitle>
            <EmptyDescription>
              Upload a file or load the demo dataset to see a data quality summary.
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

  const { qualityReport, fileName } = dataset;
  const missingEntries = Object.entries(qualityReport.missingValuesByColumn).filter(
    ([, count]) => count > 0,
  );

  return (
    <div className="max-w-4xl mx-auto px-6 py-10 space-y-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Data Quality</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Summary for <span className="font-medium text-foreground">{fileName}</span>
          </p>
        </div>
        <Button
          variant="outline"
          className="gap-2"
          onClick={() => exportDataQualityReport(qualityReport, fileName)}
          data-testid="button-download-quality-report"
        >
          <Download className="h-4 w-4" />
          Download report
        </Button>
      </div>

      <div className="grid sm:grid-cols-4 gap-4">
        <SummaryStat label="Total rows" value={qualityReport.totalRows.toLocaleString()} />
        <SummaryStat label="Duplicate rows" value={qualityReport.duplicateRowCount.toLocaleString()} />
        <SummaryStat label="Invalid dates" value={qualityReport.invalidDateCount.toLocaleString()} />
        <SummaryStat label="Invalid metrics" value={qualityReport.invalidMetricCount.toLocaleString()} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Columns</CardTitle>
          <CardDescription>Which standard fields were found in your file.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div>
            <div className="text-xs font-medium text-muted-foreground mb-1.5">Included</div>
            <div className="flex flex-wrap gap-1.5">
              {qualityReport.includedColumns.length === 0 && (
                <span className="text-sm text-muted-foreground">None</span>
              )}
              {qualityReport.includedColumns.map((c) => (
                <Badge key={c} variant="secondary" className="gap-1">
                  <CheckCircle2 className="h-3 w-3" />
                  {STANDARD_FIELD_LABELS[c]}
                </Badge>
              ))}
            </div>
          </div>
          <div>
            <div className="text-xs font-medium text-muted-foreground mb-1.5">Missing</div>
            <div className="flex flex-wrap gap-1.5">
              {qualityReport.missingColumns.length === 0 && (
                <span className="text-sm text-muted-foreground">None -- all fields mapped</span>
              )}
              {qualityReport.missingColumns.map((c) => (
                <Badge key={c} variant="outline" className="gap-1 text-muted-foreground">
                  <AlertTriangle className="h-3 w-3" />
                  {STANDARD_FIELD_LABELS[c]}
                </Badge>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      {missingEntries.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Missing values by column</CardTitle>
            <CardDescription>Count of blank cells found for each mapped field.</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Field</TableHead>
                  <TableHead className="text-right">Missing values</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {missingEntries.map(([col, count]) => (
                  <TableRow key={col}>
                    <TableCell>{STANDARD_FIELD_LABELS[col as keyof typeof STANDARD_FIELD_LABELS] ?? col}</TableCell>
                    <TableCell className="text-right">{count}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Cleaning actions performed</CardTitle>
          <CardDescription>What we did to standardize your data before analysis.</CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="space-y-2">
            {qualityReport.cleaningActions.map((action, i) => (
              <li key={i} className="flex items-start gap-2 text-sm">
                <CheckCircle2 className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                <span>{action}</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button onClick={() => navigate("/dashboard")} data-testid="button-go-dashboard">
          Continue to Performance Dashboard
        </Button>
      </div>
    </div>
  );
}

function SummaryStat({ label, value }: { label: string; value: string }) {
  return (
    <Card>
      <CardContent className="pt-6">
        <div className="text-2xl font-semibold tabular-nums">{value}</div>
        <div className="text-xs text-muted-foreground mt-1">{label}</div>
      </CardContent>
    </Card>
  );
}
