# Social Intelligence AI

Turn historical social content into smarter future strategy. Upload a CSV/XLSX export
of your social posts and get a cleaned, standardized dataset that powers performance
analysis, content classification, and AI-generated strategy.

## What's built in this scaffold

- **App shell & navigation** -- left sidebar with all nine planned pages; pages not yet
  built show a placeholder.
- **Data engine** (`src/lib/dataEngine/`):
  - `fileLoader.ts` -- CSV/XLSX parsing, file validation, worksheet listing.
  - `columnMapping.ts` -- auto-detects likely column mappings from headers.
  - `cleaning.ts` -- standardizes platforms/categories, normalizes dates and numbers,
    flags duplicates and suspicious values, preserves the original rows.
  - `metrics.ts` -- engagement rate, CTR, and aggregate calculations with
    divide-by-zero safety.
  - `exportHelpers.ts` -- CSV/Excel export and a data quality report generator.
  - `demoData.ts` -- a deterministic, labeled demo dataset (120 fictional posts).
  - `storage.ts` / `DatasetContext.tsx` -- browser-storage-backed dataset state.
- **Home** -- product pitch, benefit cards, workflow diagram, privacy notice.
- **Upload Data** -- file upload with validation, worksheet picker, preview, and
  manual column mapping.
- **Data Quality** -- missing values, duplicates, invalid dates/metrics, included vs.
  missing columns, cleaning actions, and a downloadable report.

## Not yet built (owned by later tasks)

Performance Dashboard, Content Categories, AI Caption Analyzer, Content Strategy,
Export Center, and Settings are placeholder screens for now.

## Notes

- Everything in this scaffold runs client-side; no backend or database is used. Data
  only leaves the browser if a later AI feature explicitly sends it to a server.
