import { useCallback, useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import {
  AlertCircle,
  CheckCircle2,
  FileSpreadsheet,
  Upload as UploadIcon,
  Wand2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { ConnectAccounts } from "@/components/ConnectAccounts";
import { useDataset } from "@/lib/dataEngine/DatasetContext";
import { ACCEPTED_EXTENSIONS, FileLoadError, listWorksheets, parseFile } from "@/lib/dataEngine/fileLoader";
import { autoDetectColumnMapping } from "@/lib/dataEngine/columnMapping";
import { cleanRows } from "@/lib/dataEngine/cleaning";
import { getDemoPosts, getDemoQualityReport } from "@/lib/dataEngine/demoData";
import type { ColumnMapping, ParsedFile, StandardField } from "@/lib/dataEngine/types";
import { STANDARD_FIELDS, STANDARD_FIELD_LABELS } from "@/lib/dataEngine/types";

type Step = "select" | "sheet" | "mapping";

export default function UploadPage() {
  const [, navigate] = useLocation();
  const { setDataset } = useDataset();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<Step>("select");
  const [file, setFile] = useState<File | null>(null);
  const [sheetNames, setSheetNames] = useState<string[]>([]);
  const [selectedSheet, setSelectedSheet] = useState<string>("");
  const [parsed, setParsed] = useState<ParsedFile | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping>({});
  const [error, setError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const resetAll = useCallback(() => {
    setStep("select");
    setFile(null);
    setSheetNames([]);
    setSelectedSheet("");
    setParsed(null);
    setMapping({});
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }, []);

  const handleFileSelected = useCallback(async (selected: File) => {
    setError(null);
    setIsProcessing(true);
    try {
      const lowerName = selected.name.toLowerCase();
      if (lowerName.endsWith(".xlsx") || lowerName.endsWith(".xls")) {
        const sheets = await listWorksheets(selected);
        setFile(selected);
        setSheetNames(sheets);
        if (sheets.length > 1) {
          setSelectedSheet(sheets[0]!);
          setStep("sheet");
          setIsProcessing(false);
          return;
        }
        const result = await parseFile(selected, sheets[0]);
        finishParsing(selected, result);
      } else {
        const result = await parseFile(selected);
        setFile(selected);
        finishParsing(selected, result);
      }
    } catch (err) {
      setError(err instanceof FileLoadError ? err.message : "Something went wrong reading this file. Please try again.");
      setIsProcessing(false);
    }
  }, []);

  function finishParsing(selected: File, result: ParsedFile) {
    setParsed(result);
    setMapping(autoDetectColumnMapping(result.headers));
    setStep("mapping");
    setIsProcessing(false);
  }

  const handleSheetConfirm = useCallback(async () => {
    if (!file) return;
    setError(null);
    setIsProcessing(true);
    try {
      const result = await parseFile(file, selectedSheet);
      finishParsing(file, result);
    } catch (err) {
      setError(err instanceof FileLoadError ? err.message : "Something went wrong reading this worksheet.");
      setIsProcessing(false);
    }
  }, [file, selectedSheet]);

  const previewRows = useMemo(() => (parsed ? parsed.rows.slice(0, 20) : []), [parsed]);

  const mappedCount = useMemo(
    () => STANDARD_FIELDS.filter((f) => !!mapping[f]).length,
    [mapping],
  );

  function updateMapping(field: StandardField, column: string) {
    setMapping((prev) => ({ ...prev, [field]: column === "__none__" ? null : column }));
  }

  function handleConfirmMapping() {
    if (!parsed || !file) return;
    const { posts, report } = cleanRows(parsed.rows, mapping, parsed.headers);
    setDataset({
      id: `upload-${Date.now()}`,
      source: "upload",
      fileName: parsed.fileName,
      uploadedAt: new Date().toISOString(),
      columnMapping: mapping,
      originalHeaders: parsed.headers,
      originalRows: parsed.rows,
      cleanedPosts: posts,
      qualityReport: report,
    });
    navigate("/data-quality");
  }

  function loadDemo() {
    const posts = getDemoPosts();
    const report = getDemoQualityReport(posts);
    setDataset({
      id: "demo-dataset",
      source: "demo",
      fileName: "demo_social_posts.csv",
      uploadedAt: new Date().toISOString(),
      columnMapping: {},
      originalHeaders: [],
      originalRows: [],
      cleanedPosts: posts,
      qualityReport: report,
    });
    navigate("/dashboard");
  }

  return (
    <div className="max-w-4xl mx-auto px-6 py-10 space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Upload Data</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Upload a CSV or Excel export of your social posts. Your file never leaves your browser.
        </p>
      </div>

      {error && (
        <Alert variant="destructive" data-testid="alert-upload-error">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Couldn't process this file</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {step === "select" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Choose a file</CardTitle>
            <CardDescription>
              Accepted formats: {ACCEPTED_EXTENSIONS.join(", ")}. Max size 15MB.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div
              className="border-2 border-dashed border-border rounded-lg p-10 text-center hover-elevate cursor-pointer"
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const dropped = e.dataTransfer.files?.[0];
                if (dropped) void handleFileSelected(dropped);
              }}
              data-testid="dropzone-upload"
            >
              <UploadIcon className="h-8 w-8 text-muted-foreground mx-auto mb-3" />
              <p className="text-sm font-medium">Click to browse or drag a file here</p>
              <p className="text-xs text-muted-foreground mt-1">CSV or XLSX, up to 15MB</p>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.xlsx,.xls"
                className="hidden"
                data-testid="input-file"
                onChange={(e) => {
                  const selected = e.target.files?.[0];
                  if (selected) void handleFileSelected(selected);
                }}
              />
            </div>
            {isProcessing && (
              <p className="text-sm text-muted-foreground mt-4 text-center">Reading file...</p>
            )}
            <div className="mt-6 flex items-center justify-center">
              <Button variant="outline" size="sm" className="gap-2" onClick={loadDemo} data-testid="button-load-demo">
                <Wand2 className="h-4 w-4" />
                Or explore with the demo dataset instead
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {step === "select" && <ConnectAccounts />}

      {step === "sheet" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Choose a worksheet</CardTitle>
            <CardDescription>
              This workbook has {sheetNames.length} worksheets. Pick the one that contains your post data.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Select value={selectedSheet} onValueChange={setSelectedSheet}>
              <SelectTrigger data-testid="select-worksheet">
                <SelectValue placeholder="Select a worksheet" />
              </SelectTrigger>
              <SelectContent>
                {sheetNames.map((name) => (
                  <SelectItem key={name} value={name}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="flex gap-2">
              <Button onClick={handleSheetConfirm} disabled={isProcessing} data-testid="button-confirm-sheet">
                {isProcessing ? "Loading..." : "Continue"}
              </Button>
              <Button variant="outline" onClick={resetAll}>
                Cancel
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {step === "mapping" && parsed && (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <FileSpreadsheet className="h-4 w-4" />
                {parsed.fileName}
              </CardTitle>
              <CardDescription>
                {parsed.rows.length} rows &middot; {parsed.headers.length} columns
                {parsed.selectedSheet ? ` \u00b7 Worksheet: ${parsed.selectedSheet}` : ""}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="rounded-md border border-border overflow-x-auto max-h-72">
                <Table>
                  <TableHeader>
                    <TableRow>
                      {parsed.headers.map((h) => (
                        <TableHead key={h} className="whitespace-nowrap">
                          {h}
                        </TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {previewRows.map((row, i) => (
                      <TableRow key={i}>
                        {parsed.headers.map((h) => (
                          <TableCell key={h} className="whitespace-nowrap max-w-[200px] truncate">
                            {String(row[h] ?? "")}
                          </TableCell>
                        ))}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <p className="text-xs text-muted-foreground mt-2">Showing first {previewRows.length} rows.</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Map your columns</CardTitle>
              <CardDescription>
                We auto-detected {mappedCount} of {STANDARD_FIELDS.length} fields. Adjust any mapping below --
                it's fine to leave fields unmapped if your data doesn't have them.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid sm:grid-cols-2 gap-4">
                {STANDARD_FIELDS.map((field) => (
                  <div key={field} className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <label className="text-sm font-medium">{STANDARD_FIELD_LABELS[field]}</label>
                      {mapping[field] && (
                        <Badge variant="secondary" className="text-[10px] gap-1 px-1.5 py-0">
                          <CheckCircle2 className="h-3 w-3" />
                          mapped
                        </Badge>
                      )}
                    </div>
                    <Select
                      value={mapping[field] ?? "__none__"}
                      onValueChange={(v) => updateMapping(field, v)}
                    >
                      <SelectTrigger data-testid={`select-mapping-${field}`}>
                        <SelectValue placeholder="Not mapped" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__none__">Not mapped</SelectItem>
                        {parsed.headers.map((h) => (
                          <SelectItem key={h} value={h}>
                            {h}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ))}
              </div>
              <div className="flex gap-2 mt-6">
                <Button onClick={handleConfirmMapping} data-testid="button-confirm-mapping">
                  Clean & continue to Data Quality
                </Button>
                <Button variant="outline" onClick={resetAll}>
                  Start over
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
