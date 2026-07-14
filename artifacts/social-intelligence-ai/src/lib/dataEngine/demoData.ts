// Deterministic demo dataset: 100+ fictional posts across Facebook, Instagram, and LinkedIn.
import type { CleanedPost, DataQualityReport } from "./types";
import { STANDARD_FIELDS } from "./types";

const PLATFORMS = ["Facebook", "Instagram", "LinkedIn"] as const;
const CATEGORIES = [
  "Product Update",
  "Behind The Scenes",
  "Customer Story",
  "Educational",
  "Promotional",
  "Community",
  "Thought Leadership",
  "Event",
];
const PURPOSES = ["Awareness", "Engagement", "Conversion", "Retention", "Advocacy"];
const POST_TYPES = ["Image", "Video", "Carousel", "Text", "Link", "Reel"];

const CAPTION_TEMPLATES = [
  "Excited to share our latest {topic}! Let us know what you think.",
  "Behind the scenes look at how our team tackles {topic}.",
  "A customer story about {topic} that we think you'll love.",
  "5 things you didn't know about {topic}.",
  "Join us live to talk about {topic} this week.",
  "We're celebrating {topic} with our community today.",
  "Here's why {topic} matters more than ever.",
  "Sneak peek: {topic} is coming soon.",
];

const TOPICS = [
  "our new feature",
  "team culture",
  "customer success",
  "industry trends",
  "product design",
  "sustainability",
  "our roadmap",
  "the latest release",
  "our community",
  "data privacy",
];

/** Simple seeded pseudo-random generator so the demo dataset is stable across reloads. */
function mulberry32(seed: number) {
  let a = seed;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(rand: () => number, arr: readonly T[]): T {
  return arr[Math.floor(rand() * arr.length)]!;
}

function buildDemoPosts(count: number): CleanedPost[] {
  const rand = mulberry32(20260101);
  const posts: CleanedPost[] = [];
  const startDate = new Date(Date.UTC(2025, 6, 1)); // fixed anchor date, not "now"

  for (let i = 0; i < count; i++) {
    const platform = pick(rand, PLATFORMS);
    const category = pick(rand, CATEGORIES);
    const purpose = pick(rand, PURPOSES);
    const postType = pick(rand, POST_TYPES);
    const topic = pick(rand, TOPICS);
    const template = pick(rand, CAPTION_TEMPLATES);
    const caption = template.replace("{topic}", topic);

    const dayOffset = Math.floor(rand() * 365);
    const date = new Date(startDate.getTime() + dayOffset * 24 * 60 * 60 * 1000);

    const baseReach = Math.floor(1500 + rand() * 48000);
    const impressions = Math.floor(baseReach * (1.1 + rand() * 0.6));
    const likes = Math.floor(baseReach * (0.01 + rand() * 0.08));
    const comments = Math.floor(likes * (0.02 + rand() * 0.15));
    const shares = Math.floor(likes * (0.01 + rand() * 0.1));
    const saves = Math.floor(likes * (0.01 + rand() * 0.12));
    const reactions = Math.floor(likes * (0.9 + rand() * 0.3));
    const videoViews = postType === "Video" || postType === "Reel" ? Math.floor(impressions * (0.3 + rand() * 0.5)) : 0;
    const linkClicks = postType === "Link" ? Math.floor(impressions * (0.01 + rand() * 0.05)) : Math.floor(impressions * rand() * 0.01);
    const followers = 12000 + Math.floor(i * 3.2);

    posts.push({
      postId: `DEMO-${String(i + 1).padStart(4, "0")}`,
      postDate: date.toISOString().slice(0, 10),
      platform,
      caption,
      contentCategory: category,
      contentPurpose: purpose,
      postType,
      likes,
      comments,
      shares,
      saves,
      reactions,
      reach: baseReach,
      impressions,
      videoViews,
      linkClicks,
      followers,
      sourceRowIndex: i,
      isDuplicate: false,
      hasSuspiciousValues: false,
    });
  }

  return posts;
}

export const DEMO_POST_COUNT = 120;

let cachedDemoPosts: CleanedPost[] | null = null;

export function getDemoPosts(): CleanedPost[] {
  if (!cachedDemoPosts) {
    cachedDemoPosts = buildDemoPosts(DEMO_POST_COUNT);
  }
  return cachedDemoPosts;
}

export function getDemoQualityReport(posts: CleanedPost[]): DataQualityReport {
  const missingValuesByColumn: Record<string, number> = {};
  for (const field of STANDARD_FIELDS) missingValuesByColumn[field] = 0;
  return {
    totalRows: posts.length,
    missingValuesByColumn,
    duplicateRowCount: 0,
    invalidDateCount: 0,
    invalidMetricCount: 0,
    includedColumns: [...STANDARD_FIELDS],
    missingColumns: [],
    cleaningActions: [
      "This is a labeled demo dataset -- no cleaning was necessary.",
      "Generated with realistic engagement ratios across Facebook, Instagram, and LinkedIn.",
    ],
    generatedAt: new Date().toISOString(),
  };
}
