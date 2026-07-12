# Aline

Aline is an AI virtual try-on shopping companion: paste a House of CB product link, upload a few reference photos, and see a preview of yourself wearing the item before you buy.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server
- `pnpm --filter @workspace/aline run dev` — run the web frontend
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL`, `DEFAULT_OBJECT_STORAGE_BUCKET_ID`, `PRIVATE_OBJECT_DIR`, `PUBLIC_OBJECT_SEARCH_PATHS`

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- Frontend: React + Vite (`artifacts/aline`), wouter routing, TanStack Query via Orval-generated hooks
- API: Express 5 (`artifacts/api-server`)
- DB: PostgreSQL + Drizzle ORM
- Object storage: GCS-backed presigned uploads (`@workspace/object-storage-web`, `lib/object-storage-web`)
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)

## Where things live

- OpenAPI contract: `lib/api-spec/openapi.yaml` (source of truth for all endpoints/schemas — edit here, then run codegen)
- DB schema: `lib/db/src/schema/` — `profiles`, `referencePhotos`, `products`, `generations`, `feedback`, `usageEvents`
- API routes: `artifacts/api-server/src/routes/` (`profile.ts`, `products.ts`, `generations.ts`, `feedback.ts`, `storage.ts`)
- House of CB product import/scraping: `artifacts/api-server/src/lib/houseOfCbAdapter.ts`
- Real AI try-on provider (Gemini image compositing): `artifacts/api-server/src/lib/tryOnProvider.ts`, SDK client at `lib/integrations-gemini-ai/`
- Frontend pages: `artifacts/aline/src/pages/` (Home, Profile, TryOn, Looks)

## Architecture decisions

- **No login/auth in this MVP.** There is a single implicit "demo" profile (`GET /profile` auto-creates row id 1). This also means the object storage upload endpoint (`POST /storage/uploads/request-url`) is intentionally left open rather than gated behind `req.isAuthenticated()`, deviating from the object-storage skill's default recommendation. Acceptable for a single-user demo; would need real auth + ACLs before supporting multiple real users.
- **Real AI compositing via Gemini.** "Show on Me" calls Gemini's `gemini-3-pro-image-preview` ("nano banana pro") multimodal image model with two inputs — the user's reference photo (from object storage) and the garment's product photo (fetched from its retailer CDN URL) — and a prompt instructing it to composite the garment onto the person while preserving their identity. The result is uploaded back to object storage using the same `/objects/uploads/<uuid>` convention as reference photos, so the frontend renders it with the same `StorageImage` component. Provider id: `gemini-nanobanana-v1`. Uses Replit AI Integrations (billed to AI credits), no user-provided API key.
- **Generation requires both a garment image and a reference photo.** `POST /generations` takes `imageUrl` (garment/product photo) and `referencePhotoId` (FK to `reference_photos`) — both are needed to know who to composite onto. An earlier version only sent the garment image and silently ignored the selected reference photo, which was the root cause of "the preview doesn't show me" — the mock provider had made this omission invisible.
- **Saved looks are a boolean flag**, not a separate table — a `generations.saved` column, to avoid schema duplication. `GET /looks` filters generations where `saved = true`.
- **Retailer-adapter architecture**: `houseOfCbAdapter.ts` is written as the first of potentially many retailer adapters (hostname allowlist + extractor function). Adding a new retailer means adding another allowlisted hostname and extractor, not rearchitecting the import flow.
- **Product import safety**: only House of CB hostnames are allowlisted, HTTPS-only, DNS-resolved and checked against private/loopback IP ranges, and redirects are followed manually (re-validated at each hop) rather than via `fetch`'s automatic redirect handling. Extraction failures return 422 so the frontend can fall back to a manual entry form.
- **Daily generation limit** (10/day) is enforced server-side via a `usageEvents` table and surfaced as computed `generationsToday` / `dailyGenerationLimit` fields on the `Profile` response, rather than a separate endpoint.

## Product

- Home: explains "Show on Me" and surfaces recently saved looks
- Profile: measurements + reference photo upload/management (direct-to-object-storage)
- Try-On: paste a House of CB link (or fill a manual fallback form), pick a reference photo, generate and view a labeled preview result, save or regenerate, leave categorized feedback
- Looks: grid of saved try-on results, with a clear-all action

## Known MVP limitations (intentionally scoped out for v1)

- No user accounts/login — single shared demo profile
- No Chrome extension, no automated test suite, no additional retailer adapters beyond House of CB
- Real AI compositing quality varies by garment/photo pair; occasional artifacts are expected and surfaced honestly in the UI ("AI Preview" label + disclaimer text)

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

- Orval's Zod generator emits `zod.url()` for `format: uri` string fields, which doesn't exist in the installed zod v3 — avoid `format: uri` in OpenAPI string schemas; use plain `type: string` instead.
- pnpm `overrides` for `react`/`react-dom` must use a literal version (e.g. `"19.1.0"`), not the `$react` catalog-reference syntax — `$react` only resolves if `react` is a direct dependency of the root `package.json`, which it isn't in this template.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
