// File loading: parses CSV and XLSX files into a normalized ParsedFile shape.
import Papa from "papaparse";
import * as XLSX from "xlsx";
import type { ParsedFile, RawRow } from "./types";

export const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024; // 15MB
export const ACCEPTED_EXTENSIONS = [".csv", ".xlsx", ".xls"];

export class FileLoadError extends Error {}

/** Strips path separators and unsafe characters from a user-supplied file name. */
export function sanitizeFileName(name: string): string {
  const base = name.split(/[/\\]/).pop() ?? "upload";
  return base.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 200) || "upload";
}

export function validateFile(file: File): void {
  const lowerName = file.name.toLowerCase();
  const hasValidExtension = ACCEPTED_EXTENSIONS.some((ext) =>
    lowerName.endsWith(ext),
  );
  if (!hasValidExtension) {
    throw new FileLoadError(
      "Unsupported file type. Please upload a .csv or .xlsx file.",
    );
  }
  if (file.size === 0) {
    throw new FileLoadError(
      "This file is empty. Please choose a file that contains data.",
    );
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new FileLoadError(
      `This file is too large (${(file.size / 1024 / 1024).toFixed(1)}MB). The limit is ${MAX_FILE_SIZE_BYTES / 1024 / 1024}MB.`,
    );
  }
}

/** Lists worksheet names in an XLSX/XLS file without fully parsing rows. */
export async function listWorksheets(file: File): Promise<string[]> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: "array" });
  return workbook.SheetNames;
}

async function parseCsv(file: File): Promise<ParsedFile> {
  const text = await file.text();
  if (!text.trim()) {
    throw new FileLoadError(
      "This file appears to be blank. Please upload a file that contains rows of data.",
    );
  }
  const result = Papa.parse<RawRow>(text, {
    header: true,
    skipEmptyLines: "greedy",
    dynamicTyping: false,
    transformHeader: (h) => h.trim(),
  });
  if (result.errors.length > 0) {
    const fatal = result.errors.find((e) => e.type === "Delimiter" || e.row === undefined);
    if (fatal) {
      throw new FileLoadError(
        "We couldn't read this CSV file. Please check that it's a valid, comma-separated file.",
      );
    }
  }
  const headers = result.meta.fields ?? [];
  if (headers.length === 0) {
    throw new FileLoadError(
      "No columns were found in this file. Please check the file and try again.",
    );
  }
  return {
    fileName: sanitizeFileName(file.name),
    sheetNames: [],
    selectedSheet: "",
    headers,
    rows: result.data,
  };
}

async function parseXlsx(file: File, sheetName?: string): Promise<ParsedFile> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: "array" });
  const sheetNames = workbook.SheetNames;
  if (sheetNames.length === 0) {
    throw new FileLoadError("This workbook doesn't contain any worksheets.");
  }
  const selected = sheetName && sheetNames.includes(sheetName) ? sheetName : sheetNames[0];
  const sheet = workbook.Sheets[selected];
  const rows: RawRow[] = XLSX.utils.sheet_to_json(sheet, {
    defval: "",
    raw: false,
  });
  if (rows.length === 0) {
    throw new FileLoadError(
      `The worksheet "${selected}" appears to be blank. Please choose a different worksheet or upload a file with data.`,
    );
  }
  const headers = Object.keys(rows[0]!);
  return {
    fileName: sanitizeFileName(file.name),
    sheetNames,
    selectedSheet: selected,
    headers,
    rows,
  };
}

/** Parses a File into a ParsedFile. For XLSX files with multiple sheets, pass sheetName to pick one. */
export async function parseFile(
  file: File,
  sheetName?: string,
): Promise<ParsedFile> {
  validateFile(file);
  const lowerName = file.name.toLowerCase();
  try {
    if (lowerName.endsWith(".csv")) {
      return await parseCsv(file);
    }
    return await parseXlsx(file, sheetName);
  } catch (err) {
    if (err instanceof FileLoadError) throw err;
    throw new FileLoadError(
      "We couldn't read this file. Please make sure it's a valid CSV or Excel file and try again.",
    );
  }
}
