// Client-side caption similarity search: TF-IDF vectors + cosine similarity.
// Runs entirely in the browser over the loaded dataset -- no network call, no AI cost.
// Used to surface historical posts with similar wording to a draft caption before it's
// sent to the AI analyzer, so the analyzer can be grounded in the user's own top performers.
import type { CleanedPost } from "./types";
import { calcEngagementRate, calcTotalEngagement, sum } from "./metrics";

const STOPWORDS = new Set([
  "a", "an", "the", "and", "or", "but", "if", "of", "to", "in", "on", "for", "with", "at", "by",
  "from", "up", "about", "into", "over", "after", "is", "are", "was", "were", "be", "been", "being",
  "this", "that", "these", "those", "it", "its", "as", "we", "our", "you", "your", "i", "we're",
  "so", "just", "out", "not", "have", "has", "had", "do", "does", "did", "will", "would", "can",
  "could", "should", "than", "then", "here", "there", "what", "when", "which", "who", "how",
]);

/** Lowercases, strips punctuation/emoji/urls, and splits into non-stopword tokens. */
export function tokenizeCaption(caption: string): string[] {
  const withoutUrls = caption.replace(/https?:\/\/\S+/g, " ");
  const withoutHashtagsAndMentions = withoutUrls.replace(/[#@]\w+/g, " ");
  const cleaned = withoutHashtagsAndMentions
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ");
  return cleaned
    .split(/\s+/)
    .filter((token) => token.length > 1 && !STOPWORDS.has(token));
}

interface Document {
  id: number;
  tokens: string[];
  termFrequency: Map<string, number>;
}

function buildDocument(id: number, caption: string): Document {
  const tokens = tokenizeCaption(caption);
  const termFrequency = new Map<string, number>();
  for (const token of tokens) {
    termFrequency.set(token, (termFrequency.get(token) ?? 0) + 1);
  }
  // Normalize by document length so long captions don't dominate purely by word count.
  if (tokens.length > 0) {
    for (const [term, count] of termFrequency) {
      termFrequency.set(term, count / tokens.length);
    }
  }
  return { id, tokens, termFrequency };
}

function buildIdf(documents: Document[]): Map<string, number> {
  const docFrequency = new Map<string, number>();
  for (const doc of documents) {
    for (const term of doc.termFrequency.keys()) {
      docFrequency.set(term, (docFrequency.get(term) ?? 0) + 1);
    }
  }
  const idf = new Map<string, number>();
  const totalDocs = documents.length;
  for (const [term, df] of docFrequency) {
    // Smoothed IDF so a term appearing in every document doesn't collapse to zero.
    idf.set(term, Math.log((1 + totalDocs) / (1 + df)) + 1);
  }
  return idf;
}

function tfidfVector(doc: Document, idf: Map<string, number>): Map<string, number> {
  const vector = new Map<string, number>();
  for (const [term, tf] of doc.termFrequency) {
    vector.set(term, tf * (idf.get(term) ?? 0));
  }
  return vector;
}

function cosineSimilarity(a: Map<string, number>, b: Map<string, number>): number {
  let dot = 0;
  for (const [term, weight] of a) {
    const other = b.get(term);
    if (other) dot += weight * other;
  }
  let normA = 0;
  for (const weight of a.values()) normA += weight * weight;
  let normB = 0;
  for (const weight of b.values()) normB += weight * weight;
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export interface SimilarPost {
  post: CleanedPost;
  similarity: number; // 0-1
  totalEngagement: number;
  engagementRate: number | null;
}

export interface SimilarityResult {
  available: boolean;
  similarPosts: SimilarPost[];
  avgEngagementRateOfSimilar: number | null;
  avgTotalEngagementOfSimilar: number | null;
}

/**
 * Finds the top-N historical posts whose captions are most similar (by TF-IDF cosine
 * similarity) to a draft caption. Posts without a caption are skipped. Returns
 * `available: false` when there are no captioned historical posts to compare against.
 */
export function findSimilarPosts(
  draftCaption: string,
  historicalPosts: CleanedPost[],
  limit = 5,
): SimilarityResult {
  const captioned = historicalPosts.filter((p): p is CleanedPost & { caption: string } => !!p.caption?.trim());
  const draftTokens = tokenizeCaption(draftCaption);

  if (captioned.length === 0 || draftTokens.length === 0) {
    return { available: false, similarPosts: [], avgEngagementRateOfSimilar: null, avgTotalEngagementOfSimilar: null };
  }

  const historicalDocs = captioned.map((p, i) => buildDocument(i, p.caption));
  const draftDoc = buildDocument(-1, draftCaption);
  const idf = buildIdf([...historicalDocs, draftDoc]);
  const draftVector = tfidfVector(draftDoc, idf);

  const scored = historicalDocs.map((doc, i) => ({
    post: captioned[i]!,
    similarity: cosineSimilarity(draftVector, tfidfVector(doc, idf)),
  }));

  const topMatches = scored
    .filter((s) => s.similarity > 0)
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, limit);

  const similarPosts: SimilarPost[] = topMatches.map(({ post, similarity }) => ({
    post,
    similarity,
    totalEngagement: calcTotalEngagement(post),
    engagementRate: calcEngagementRate(post).engagementRate,
  }));

  const rates = similarPosts.map((s) => s.engagementRate).filter((r): r is number => r != null);
  const avgEngagementRateOfSimilar = rates.length > 0 ? sum(rates) / rates.length : null;
  const avgTotalEngagementOfSimilar =
    similarPosts.length > 0 ? sum(similarPosts.map((s) => s.totalEngagement)) / similarPosts.length : null;

  return {
    available: similarPosts.length > 0,
    similarPosts,
    avgEngagementRateOfSimilar,
    avgTotalEngagementOfSimilar,
  };
}

/** Buckets a post's engagement rate into a rough percentile label among its historical peers, for AI context. */
export function summarizePerformance(rate: number | null, allRates: number[]): string {
  if (rate == null || allRates.length === 0) return "performance unknown (no engagement rate data)";
  const sorted = [...allRates].sort((a, b) => a - b);
  const rank = sorted.filter((r) => r <= rate).length;
  const percentile = Math.round((rank / sorted.length) * 100);
  if (percentile >= 90) return `top 10% by engagement rate (${(rate * 100).toFixed(1)}%)`;
  if (percentile >= 75) return `top 25% by engagement rate (${(rate * 100).toFixed(1)}%)`;
  if (percentile >= 50) return `above median engagement rate (${(rate * 100).toFixed(1)}%)`;
  if (percentile >= 25) return `below median engagement rate (${(rate * 100).toFixed(1)}%)`;
  return `bottom 25% by engagement rate (${(rate * 100).toFixed(1)}%)`;
}
