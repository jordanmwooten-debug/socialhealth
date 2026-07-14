// The cleaning pipeline: standardizes, coerces, and validates raw rows into CleanedPost records.
import type {
  CleanedPost,
  ColumnMapping,
  DataQualityReport,
  RawRow,
  StandardField,
} from "./types";
import { NUMERIC_FIELDS, STANDARD_FIELDS } from "./types";

const PLATFORM_ALIASES: Record<string, string> = {
  fb: "Facebook",
  facebook: "Facebook",
  ig: "Instagram",
  insta: "Instagram",
  instagram: "Instagram",
  li: "LinkedIn",
  linkedin: "LinkedIn",
  "linked in": "LinkedIn",
  x: "X (Twitter)",
  twitter: "X (Twitter)",
  tiktok: "TikTok",
  "tik tok": "TikTok",
  youtube: "YouTube",
  yt: "YouTube",
  pinterest: "Pinterest",
};

function standardizePlatform(value: string): string {
  const key = value.trim().toLowerCase();
  return PLATFORM_ALIASES[key] ?? titleCase(value.trim());
}

function titleCase(value: string): string {
  return value
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");
}

/** Coerces a raw numeric-looking cell (possibly with commas, currency symbols, or % signs) to a number. */
function coerceNumeric(raw: unknown): { value: number | null; invalid: boolean } {
  if (raw === null || raw === undefined) return { value: null, invalid: false };
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? { value: raw, invalid: false } : { value: null, invalid: true };
  }
  const str = String(raw).trim();
  if (str === "") return { value: null, invalid: false };
  const cleaned = str.replace(/[,$%\s]/g, "");
  if (cleaned === "" || cleaned === "-") return { value: null, invalid: false };
  const num = Number(cleaned);
  if (Number.isNaN(num)) return { value: null, invalid: true };
  return { value: num, invalid: false };
}

/** Parses a date cell into an ISO yyyy-MM-dd string, tolerating common formats and Excel serials. */
function parseDate(raw: unknown): { value: string | null; invalid: boolean } {
  if (raw === null || raw === undefined) return { value: null, invalid: false };
  if (typeof raw === "number") {
    // Excel serial date (days since 1899-12-30).
    const epoch = new Date(Date.UTC(1899, 11, 30));
    const ms = raw * 24 * 60 * 60 * 1000;
    const date = new Date(epoch.getTime() + ms);
    if (Number.isNaN(date.getTime())) return { value: null, invalid: true };
    return { value: date.toISOString().slice(0, 10), invalid: false };
  }
  const str = String(raw).trim();
  if (str === "") return { value: null, invalid: false };
  const direct = new Date(str);
  if (!Number.isNaN(direct.getTime())) {
    return { value: direct.toISOString().slice(0, 10), invalid: false };
  }
  // Try MM/DD/YYYY or DD/MM/YYYY style with slashes/dashes explicitly.
  const match = str.match(/^(\d{1,4})[/-](\d{1,2})[/-](\d{1,4})$/);
  if (match) {
    const [, a, b, c] = match;
    const partsAsNumbers = [a, b, c].map(Number);
    // Assume yyyy-mm-dd if first part is 4 digits, else mm/dd/yyyy.
    let y: number, m: number, d: number;
    if (a!.length === 4) {
      [y, m, d] = partsAsNumbers as [number, number, number];
    } else {
      [m, d, y] = partsAsNumbers as [number, number, number];
      if (y < 100) y += 2000;
    }
    const candidate = new Date(Date.UTC(y, m - 1, d));
    if (!Number.isNaN(candidate.getTime())) {
      return { value: candidate.toISOString().slice(0, 10), invalid: false };
    }
  }
  return { value: null, invalid: true };
}

function normalizeText(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  const str = String(raw).trim();
  return str === "" ? null : str;
}

/** Simple near-duplicate detection: normalized caption text collapsed to lowercase/whitespace. */
function captionFingerprint(caption: string | null): string | null {
  if (!caption) return null;
  return caption.toLowerCase().replace(/\s+/g, " ").replace(/[^\w\s]/g, "").trim();
}

export interface CleaningResult {
  posts: CleanedPost[];
  report: DataQualityReport;
}

/**
 * Cleans and standardizes raw rows into CleanedPost records using the given column mapping.
 * Safe against missing columns, blank rows, malformed dates, and text-in-numeric-column values.
 */
export function cleanRows(
  rows: RawRow[],
  mapping: ColumnMapping,
  headers: string[],
): CleaningResult {
  const cleaningActions: string[] = [];
  const missingValuesByColumn: Record<string, number> = {};
  const includedColumns: StandardField[] = STANDARD_FIELDS.filter((f) => !!mapping[f]);
  const missingColumns: StandardField[] = STANDARD_FIELDS.filter((f) => !mapping[f]);

  for (const field of STANDARD_FIELDS) {
    missingValuesByColumn[field] = 0;
  }

  let invalidDateCount = 0;
  let invalidMetricCount = 0;

  const posts: CleanedPost[] = [];
  const seenFingerprints = new Map<string, number>(); // fingerprint -> index in posts
  const seenExactRows = new Set<string>();
  let droppedBlankRows = 0;
  let duplicateRowCount = 0;

  rows.forEach((row, index) => {
    // Skip fully blank rows (every mapped cell is empty).
    const anyMappedValue = STANDARD_FIELDS.some((field) => {
      const col = mapping[field];
      if (!col) return false;
      const v = row[col];
      return v !== null && v !== undefined && String(v).trim() !== "";
    });
    if (!anyMappedValue) {
      droppedBlankRows += 1;
      return;
    }

    const post: Partial<CleanedPost> = {
      sourceRowIndex: index,
      isDuplicate: false,
      hasSuspiciousValues: false,
    };

    for (const field of STANDARD_FIELDS) {
      const col = mapping[field];
      const rawValue = col ? row[col] : undefined;

      if (field === "postDate") {
        const { value, invalid } = parseDate(rawValue);
        post.postDate = value;
        if (invalid) invalidDateCount += 1;
        if (value === null) missingValuesByColumn[field]! += 1;
      } else if (field === "platform") {
        const text = normalizeText(rawValue);
        post.platform = text ? standardizePlatform(text) : null;
        if (!post.platform) missingValuesByColumn[field]! += 1;
      } else if (field === "contentCategory" || field === "contentPurpose" || field === "postType") {
        const text = normalizeText(rawValue);
        const finalText = text ? titleCase(text) : null;
        (post as Record<string, unknown>)[field] = finalText;
        if (!finalText) missingValuesByColumn[field]! += 1;
      } else if (NUMERIC_FIELDS.includes(field)) {
        const { value, invalid } = coerceNumeric(rawValue);
        (post as Record<string, unknown>)[field] = value;
        if (invalid) invalidMetricCount += 1;
        if (value === null) missingValuesByColumn[field]! += 1;
        if (value !== null && value < 0) post.hasSuspiciousValues = true;
      } else {
        const text = normalizeText(rawValue);
        (post as Record<string, unknown>)[field] = text;
        if (!text) missingValuesByColumn[field]! += 1;
      }
    }

    // Flag impossible/suspicious metric relationships (e.g. likes far exceeding reach).
    if (
      post.reach != null &&
      post.impressions != null &&
      post.reach > post.impressions * 1.5
    ) {
      post.hasSuspiciousValues = true;
    }

    const exactKey = JSON.stringify(STANDARD_FIELDS.map((f) => post[f]));
    if (seenExactRows.has(exactKey)) {
      post.isDuplicate = true;
      duplicateRowCount += 1;
    } else {
      seenExactRows.add(exactKey);
    }

    const fingerprint = captionFingerprint(post.caption ?? null);
    if (fingerprint && fingerprint.length > 10) {
      if (seenFingerprints.has(fingerprint) && !post.isDuplicate) {
        post.isDuplicate = true;
        duplicateRowCount += 1;
      } else if (!seenFingerprints.has(fingerprint)) {
        seenFingerprints.set(fingerprint, posts.length);
      }
    }

    posts.push(post as CleanedPost);
  });

  if (droppedBlankRows > 0) {
    cleaningActions.push(`Dropped ${droppedBlankRows} fully blank row(s).`);
  }
  cleaningActions.push("Trimmed whitespace and standardized text casing.");
  cleaningActions.push("Standardized platform names (e.g. \"fb\" -> \"Facebook\").");
  cleaningActions.push("Normalized dates to ISO format (yyyy-mm-dd), including Excel serial dates.");
  cleaningActions.push("Coerced numeric columns, stripping commas, currency symbols, and percent signs.");
  if (duplicateRowCount > 0) {
    cleaningActions.push(`Flagged ${duplicateRowCount} exact or near-duplicate row(s) (not removed).`);
  }
  if (invalidDateCount > 0) {
    cleaningActions.push(`Found ${invalidDateCount} value(s) that could not be parsed as a date.`);
  }
  if (invalidMetricCount > 0) {
    cleaningActions.push(`Found ${invalidMetricCount} non-numeric value(s) in metric columns.`);
  }

  const report: DataQualityReport = {
    totalRows: posts.length,
    missingValuesByColumn,
    duplicateRowCount,
    invalidDateCount,
    invalidMetricCount,
    includedColumns,
    missingColumns,
    cleaningActions,
    generatedAt: new Date().toISOString(),
  };

  return { posts, report };
}

export { standardizePlatform, titleCase };
