// Core types shared across the Social Intelligence AI data engine.

/** The standard fields every post can be mapped to, regardless of source spreadsheet layout. */
export const STANDARD_FIELDS = [
  "postId",
  "postDate",
  "platform",
  "caption",
  "contentCategory",
  "contentPurpose",
  "postType",
  "likes",
  "comments",
  "shares",
  "saves",
  "reactions",
  "reach",
  "impressions",
  "videoViews",
  "linkClicks",
  "followers",
] as const;

export type StandardField = (typeof STANDARD_FIELDS)[number];

export const STANDARD_FIELD_LABELS: Record<StandardField, string> = {
  postId: "Post ID",
  postDate: "Post date",
  platform: "Platform",
  caption: "Caption",
  contentCategory: "Content category",
  contentPurpose: "Content purpose",
  postType: "Post type",
  likes: "Likes",
  comments: "Comments",
  shares: "Shares",
  saves: "Saves",
  reactions: "Reactions",
  reach: "Reach",
  impressions: "Impressions",
  videoViews: "Video views",
  linkClicks: "Link clicks",
  followers: "Followers",
};

/** Fields that must be coerced to numbers during cleaning. */
export const NUMERIC_FIELDS: StandardField[] = [
  "likes",
  "comments",
  "shares",
  "saves",
  "reactions",
  "reach",
  "impressions",
  "videoViews",
  "linkClicks",
  "followers",
];

export const REQUIRED_FIELDS: StandardField[] = ["postDate", "platform"];

/** A raw row as parsed straight out of CSV/XLSX, before any mapping. */
export type RawRow = Record<string, unknown>;

/** A column mapping from the standard field to the source column header (or null if unmapped). */
export type ColumnMapping = Partial<Record<StandardField, string | null>>;

/** A single cleaned, standardized post record. */
export interface CleanedPost {
  postId: string | null;
  postDate: string | null; // ISO yyyy-MM-dd
  platform: string | null;
  caption: string | null;
  contentCategory: string | null;
  contentPurpose: string | null;
  postType: string | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  saves: number | null;
  reactions: number | null;
  reach: number | null;
  impressions: number | null;
  videoViews: number | null;
  linkClicks: number | null;
  followers: number | null;
  /** Row index in the original uploaded file (0-based), for traceability. */
  sourceRowIndex: number;
  /** True if this row was flagged as a likely duplicate of another row. */
  isDuplicate: boolean;
  /** True if any numeric value looked suspicious/out of range. */
  hasSuspiciousValues: boolean;
}

export interface DataQualityReport {
  totalRows: number;
  missingValuesByColumn: Record<string, number>;
  duplicateRowCount: number;
  invalidDateCount: number;
  invalidMetricCount: number;
  includedColumns: StandardField[];
  missingColumns: StandardField[];
  cleaningActions: string[];
  generatedAt: string;
}

export interface ParsedFile {
  fileName: string;
  sheetNames: string[];
  selectedSheet: string;
  headers: string[];
  rows: RawRow[];
}

export interface Dataset {
  id: string;
  source: "upload" | "demo" | "social";
  fileName: string;
  uploadedAt: string;
  columnMapping: ColumnMapping;
  originalHeaders: string[];
  originalRows: RawRow[];
  cleanedPosts: CleanedPost[];
  qualityReport: DataQualityReport;
}
