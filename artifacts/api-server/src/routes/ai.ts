import { Router, type IRouter } from "express";
import {
  ClassifyCaptionsBody,
  ClassifyCaptionsResponse,
  AnalyzeCaptionBody,
  AnalyzeCaptionResponse,
  GenerateContentStrategyBody,
  GenerateContentStrategyResponse,
  SummarizeMonthlyReportBody,
  SummarizeMonthlyReportResponse,
  GetAiStatusResponse,
} from "@workspace/api-zod";
import { AiServiceError, generateStructured, getAiStatus, getCached, setCached, Type, type Schema } from "../lib/aiService";

const router: IRouter = Router();

// ---------------------------------------------------------------------------
// GET /ai/status
// ---------------------------------------------------------------------------

router.get("/ai/status", (_req, res) => {
  res.json(GetAiStatusResponse.parse(getAiStatus()));
});

// Note: these endpoints have no `security` requirement in the OpenAPI spec and are
// shared across multiple frontends (e.g. Social Intelligence AI has no Clerk session
// of its own), so they intentionally do not gate behind requireAuth.

function handleAiError(req: { log: { error: (obj: unknown, msg: string) => void } }, res: { status: (n: number) => { json: (b: unknown) => void } }, error: unknown, fallbackMessage: string): void {
  if (error instanceof AiServiceError) {
    res.status(503).json({ error: error.message, code: "ai_unavailable" });
    return;
  }
  req.log.error({ error }, fallbackMessage);
  res.status(503).json({
    error: "The AI service is temporarily unavailable. Please try again in a moment.",
    code: "ai_unavailable",
  });
}

// ---------------------------------------------------------------------------
// POST /ai/classify-captions
// ---------------------------------------------------------------------------

const classifyResultSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    results: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          category: { type: Type.STRING },
          categoryConfidence: { type: Type.NUMBER },
          secondaryCategory: { type: Type.STRING, nullable: true },
          purpose: { type: Type.STRING, nullable: true },
          purposeConfidence: { type: Type.NUMBER, nullable: true },
          explanation: { type: Type.STRING },
        },
        required: ["id", "category", "categoryConfidence", "explanation"],
      },
    },
  },
  required: ["results"],
};

router.post("/ai/classify-captions", async (req, res): Promise<void> => {
  const parsed = ClassifyCaptionsBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const { captions, categories, purposes = [] } = parsed.data;

  const cached = getCached<unknown>("classifyCaptions", parsed.data);
  if (cached) {
    res.json(ClassifyCaptionsResponse.parse(cached));
    return;
  }

  const systemInstruction = [
    "You are a social media content strategist classifying captions into an organization's own content categories and purposes.",
    "Always prefer one of the caller-supplied categories/purposes when it reasonably fits. Only propose a category not in the supplied list if none of them fit at all.",
    "Give a concise, one-sentence explanation for each classification and a confidence score between 0 and 1.",
  ].join(" ");

  const prompt = JSON.stringify({
    instructions: "Classify each caption below. Return one result per input id, in the same order.",
    categories,
    purposes,
    captions,
  });

  try {
    const result = await generateStructured({
      operation: "classifyCaptions",
      systemInstruction,
      prompt,
      responseSchema: classifyResultSchema,
      parse: (raw) => ClassifyCaptionsResponse.parse(raw),
    });
    setCached("classifyCaptions", parsed.data, result);
    res.json(result);
  } catch (error) {
    handleAiError(req, res, error, "Failed to classify captions");
  }
});

// ---------------------------------------------------------------------------
// POST /ai/analyze-caption
// ---------------------------------------------------------------------------

const analyzeCaptionSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    predictedCategory: { type: Type.STRING, nullable: true },
    predictedPurpose: { type: Type.STRING, nullable: true },
    predictedPerformanceLevel: { type: Type.STRING, enum: ["low", "medium", "high"] },
    strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
    weaknesses: { type: Type.ARRAY, items: { type: Type.STRING } },
    recommendedHook: { type: Type.STRING },
    recommendedCta: { type: Type.STRING },
    recommendedLength: { type: Type.STRING },
    platformTips: { type: Type.ARRAY, items: { type: Type.STRING } },
    suggestedHashtags: { type: Type.ARRAY, items: { type: Type.STRING } },
    revisedCaption: { type: Type.STRING },
    explanation: { type: Type.STRING },
  },
  required: [
    "predictedPerformanceLevel",
    "strengths",
    "weaknesses",
    "recommendedHook",
    "recommendedCta",
    "recommendedLength",
    "platformTips",
    "suggestedHashtags",
    "revisedCaption",
    "explanation",
  ],
};

router.post("/ai/analyze-caption", async (req, res): Promise<void> => {
  const parsed = AnalyzeCaptionBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const { caption, platform, categories = [], purposes = [], topPerformingExamples = [] } = parsed.data;

  const cached = getCached<unknown>("analyzeCaption", parsed.data);
  if (cached) {
    res.json(AnalyzeCaptionResponse.parse(cached));
    return;
  }

  const systemInstruction = [
    "You are a social media copy editor. Analyze a draft caption before it is posted.",
    "Predict its category/purpose using only the caller's existing categories/purposes when possible, predict a performance level, list concrete strengths and weaknesses, and give an improved, ready-to-post revised caption.",
    "Keep hook/CTA/length recommendations concrete and platform-appropriate.",
  ].join(" ");

  const prompt = JSON.stringify({
    caption,
    platform,
    categories,
    purposes,
    topPerformingExamples,
  });

  try {
    const result = await generateStructured({
      operation: "analyzeCaption",
      systemInstruction,
      prompt,
      responseSchema: analyzeCaptionSchema,
      parse: (raw) => AnalyzeCaptionResponse.parse(raw),
    });
    setCached("analyzeCaption", parsed.data, result);
    res.json(result);
  } catch (error) {
    handleAiError(req, res, error, "Failed to analyze caption");
  }
});

// ---------------------------------------------------------------------------
// POST /ai/generate-strategy
// ---------------------------------------------------------------------------

const strategySchema: Schema = {
  type: Type.OBJECT,
  properties: {
    summary: { type: Type.STRING },
    recommendedCategories: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          category: { type: Type.STRING },
          rationale: { type: Type.STRING },
          targetFrequency: { type: Type.STRING },
        },
        required: ["category", "rationale", "targetFrequency"],
      },
    },
    contentCalendar: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          dayOffset: { type: Type.INTEGER },
          category: { type: Type.STRING },
          purpose: { type: Type.STRING, nullable: true },
          platform: { type: Type.STRING, nullable: true },
          ideaSummary: { type: Type.STRING },
        },
        required: ["dayOffset", "category", "ideaSummary"],
      },
    },
    risks: { type: Type.ARRAY, items: { type: Type.STRING } },
  },
  required: ["summary", "recommendedCategories", "contentCalendar", "risks"],
};

router.post("/ai/generate-strategy", async (req, res): Promise<void> => {
  const parsed = GenerateContentStrategyBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const {
    categoryPerformance,
    topPurposes = [],
    platforms = [],
    postingCadenceSummary,
    goals,
    planningHorizonDays,
  } = parsed.data;

  const cached = getCached<unknown>("generateStrategy", parsed.data);
  if (cached) {
    res.json(GenerateContentStrategyResponse.parse(cached));
    return;
  }

  const systemInstruction = [
    "You are a social media strategist. Build a content strategy and a day-by-day posting calendar from pre-aggregated performance summaries, not raw post data.",
    `Produce a calendar covering exactly ${planningHorizonDays} days, using dayOffset 0-indexed from today.`,
    "Base recommendations on which existing categories perform best, and be specific about frequency and rationale.",
  ].join(" ");

  const prompt = JSON.stringify({
    categoryPerformance,
    topPurposes,
    platforms,
    postingCadenceSummary,
    goals,
    planningHorizonDays,
  });

  try {
    const result = await generateStructured({
      operation: "generateContentStrategy",
      systemInstruction,
      prompt,
      responseSchema: strategySchema,
      parse: (raw) => GenerateContentStrategyResponse.parse(raw),
    });
    setCached("generateStrategy", parsed.data, result);
    res.json(result);
  } catch (error) {
    handleAiError(req, res, error, "Failed to generate content strategy");
  }
});

// ---------------------------------------------------------------------------
// POST /ai/summarize-report
// ---------------------------------------------------------------------------

const reportSummarySchema: Schema = {
  type: Type.OBJECT,
  properties: {
    executiveSummary: { type: Type.STRING },
    keyWins: { type: Type.ARRAY, items: { type: Type.STRING } },
    areasForImprovement: { type: Type.ARRAY, items: { type: Type.STRING } },
    recommendations: { type: Type.ARRAY, items: { type: Type.STRING } },
  },
  required: ["executiveSummary", "keyWins", "areasForImprovement", "recommendations"],
};

router.post("/ai/summarize-report", async (req, res): Promise<void> => {
  const parsed = SummarizeMonthlyReportBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const {
    periodLabel,
    categoryPerformance = [],
    topPosts,
    totalPosts,
    avgEngagementRate,
    previousPeriodAvgEngagementRate,
  } = parsed.data;

  const cached = getCached<unknown>("summarizeReport", parsed.data);
  if (cached) {
    res.json(SummarizeMonthlyReportResponse.parse(cached));
    return;
  }

  const systemInstruction = [
    "You are writing the executive summary section of a monthly social media performance report for a business stakeholder.",
    "Be concrete and reference the numbers given. Call out real wins, real areas for improvement, and actionable recommendations for next month.",
  ].join(" ");

  const prompt = JSON.stringify({
    periodLabel,
    categoryPerformance,
    topPosts,
    totalPosts,
    avgEngagementRate,
    previousPeriodAvgEngagementRate,
  });

  try {
    const result = await generateStructured({
      operation: "summarizeMonthlyReport",
      systemInstruction,
      prompt,
      responseSchema: reportSummarySchema,
      parse: (raw) => SummarizeMonthlyReportResponse.parse(raw),
    });
    setCached("summarizeReport", parsed.data, result);
    res.json(result);
  } catch (error) {
    handleAiError(req, res, error, "Failed to summarize report");
  }
});

export default router;
