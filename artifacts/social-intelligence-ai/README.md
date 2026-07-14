# Social Intelligence AI

A browser-based social media analytics workbench. Upload a performance export from
Instagram, TikTok, LinkedIn, or any similar platform and get data cleaning, a
performance dashboard, AI-assisted content categorization, an AI caption analyzer,
and an AI-generated content strategy with a posting calendar and monthly report --
all exportable in one place.

## What it does

1. **Upload Data** -- import a CSV/XLSX export (or load the built-in demo dataset),
   map its columns to standard fields (platform, caption, likes, reach, etc.), and
   the app cleans it: flags duplicates, coerces numeric fields, and reports what was
   fixed.
2. **Data Quality** -- a report of missing values, duplicate rows, invalid dates,
   and other issues found while cleaning the upload.
3. **Performance Dashboard** -- filterable metrics (engagement rate, reach,
   impressions, click-through rate, etc.) with per-platform and per-category
   breakdowns.
4. **Content Categories** -- view how each content category performs, and use AI to
   suggest a category and purpose for uncategorized posts based on their captions.
   Every suggestion is reviewed and applied manually (or in bulk, above a
   configurable confidence threshold).
5. **AI Caption Analyzer** -- draft a caption and get an AI performance prediction,
   a rewrite suggestion, and a comparison against your own similar past posts.
6. **Content Strategy** -- generate an AI content strategy (recommended categories,
   posting cadence, risks) for a date range, turn it into an editable posting
   calendar, and generate an AI-written monthly report combining your metrics with
   an executive summary.
7. **Export Center** -- download every dataset, report, and AI output the app has
   produced (cleaned/classified dataset, data quality report, performance summary,
   category summary, content calendar, AI strategy, monthly report) as CSV, Excel,
   text, or HTML/PDF.
8. **Settings** -- check whether the AI service is connected, set defaults (org
   name, platforms) used when generating new strategies and reports, choose which
   metric the engagement-rate formula divides by, tune the auto-classification
   confidence threshold, control whether your dataset is kept in this browser
   between visits, and reset all local data.

## Running it

This artifact is part of a pnpm monorepo. From the repo root:

```bash
pnpm --filter @workspace/social-intelligence-ai run dev
```

The workflow `artifacts/social-intelligence-ai: web` runs this command and serves
the app at its configured preview path. A companion `artifacts/api-server` service
must also be running -- it proxies the AI requests (classification, caption
analysis, strategy generation, report summarization) to Google Gemini.

## AI configuration

AI features are powered by Google Gemini through Replit's AI Integrations proxy.
The API server checks for `AI_INTEGRATIONS_GEMINI_API_KEY` and
`AI_INTEGRATIONS_GEMINI_BASE_URL` at startup. The Settings page's "AI service
status" card calls `GET /ai/status` to show whether these are configured, without
making a billed request to Gemini just to check.

If the AI service isn't configured, every other part of the app (upload, cleaning,
dashboard, exports) still works -- only classification, caption analysis, strategy
generation, and report summarization require it.

The first time any page in a browser session sends data to Gemini, a one-time
consent notice explains what's being sent (caption text and aggregated performance
numbers -- never raw file uploads or personal data) before the request goes out.

## Accepted file formats

CSV and XLSX. During column mapping you assign each of your file's columns to a
standard field:

| Field | Notes |
| --- | --- |
| Post date | Required |
| Platform | Required |
| Post ID, caption, content category, content purpose, post type | Optional, used for categorization and captions |
| Likes, comments, shares, saves, reactions | Optional, summed into "total engagement" |
| Reach, impressions | Optional, used as the engagement-rate denominator |
| Video views, link clicks, followers | Optional, power click-through/view-rate metrics |

Unmapped columns are ignored. Missing required fields, invalid dates, and
out-of-range numeric values are flagged in the Data Quality report rather than
silently dropped.

## Metric methodology

- **Total engagement** = likes + comments + shares + saves + reactions (whichever
  are present).
- **Engagement rate** = total engagement / reach or total engagement / impressions,
  depending on the "default engagement-rate formula" in Settings (falls back to
  the other metric on posts missing the chosen one). This single setting controls
  every engagement rate shown across the dashboard, categories, strategy, and
  reports.
- **Click-through rate** = link clicks / reach or impressions (whichever is
  available).
- **Video view rate** = video views / reach or impressions.
- **Amplification rate** = shares / reach or impressions.

## Privacy and data handling

- Everything runs client-side in the browser. Your uploaded file is parsed locally
  and never stored on a server.
- With "Save dataset locally" on (default), the cleaned dataset is kept in this
  browser's `localStorage` so it survives a page refresh. Turn it off to keep data
  in memory only for the current session.
- Generated content strategies, calendars, and monthly reports are always kept in
  `localStorage` (regardless of the save-locally toggle) so the Export Center can
  offer your most recent output -- "Reset all data" in Settings clears these too.
- AI requests send only caption text and aggregated/derived performance numbers to
  Gemini -- never the raw uploaded file.

## Known limitations

- There is no authentication or multi-user support -- this is a single-browser,
  single-session tool. Data does not sync across devices or browsers.
- AI classification, caption analysis, and strategy generation depend on the
  configured Gemini connection; without it, those features show an error and the
  rest of the app is unaffected.
- The content calendar and monthly report always reflect the *most recently
  generated* strategy/report in this browser -- generating a new one for a
  different dataset replaces the old one rather than keeping a history.

## Future improvements

- Persist multiple saved strategies/reports (e.g. one per month) instead of only
  the most recent.
- Add sign-in so a user's data and AI usage can be scoped per account rather than
  per browser.
- Surface a warning before deleting the last remaining profile/dataset, and a
  proper account-deletion flow, once accounts exist.
