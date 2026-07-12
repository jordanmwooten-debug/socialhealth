# Aline

Aline is an AI virtual try-on shopping companion: paste a product link from almost any online store, upload a few reference photos, and see a preview of yourself wearing the item before you buy.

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
- Auth: Clerk (`@clerk/react` on the frontend, `@clerk/express` middleware on the API)
- DB: PostgreSQL + Drizzle ORM
- Object storage: GCS-backed presigned uploads (`@workspace/object-storage-web`, `lib/object-storage-web`)
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)

## Where things live

- OpenAPI contract: `lib/api-spec/openapi.yaml` (source of truth for all endpoints/schemas — edit here, then run codegen)
- DB schema: `lib/db/src/schema/` — `users`, `profiles`, `referencePhotos`, `products`, `generations`, `feedback`, `usageEvents`
- API routes: `artifacts/api-server/src/routes/` (`profile.ts` incl. `profiles` CRUD, `products.ts`, `generations.ts`, `feedback.ts`, `storage.ts`)
- Generic product import/scraping (any retailer): `artifacts/api-server/src/lib/productImportAdapter.ts`
- Real AI try-on provider (Gemini image compositing): `artifacts/api-server/src/lib/tryOnProvider.ts`, SDK client at `lib/integrations-gemini-ai/`
- Frontend pages: `artifacts/aline/src/pages/` (Home, Profile, TryOn, Looks, History)
- Auth wiring: `artifacts/aline/src/App.tsx` (ClerkProvider, sign-in/up routes, route gating), `artifacts/aline/src/components/layout.tsx` (nav + profile switcher), `artifacts/aline/src/components/profile-switcher.tsx`

## Architecture decisions

- **Real accounts via Clerk, with multiple try-on profiles per account.** Every account has one or more "profiles" (e.g. self, partner, kid) that own their own measurements, reference photos, generations, and saved looks. Exactly one profile per account is "active" at a time (`users.activeProfileId`, no FK constraint to avoid circular table creation between `users` and `profiles` — enforced in application code instead); all data-fetching routes implicitly scope to the caller's active profile, so switching the active profile is enough to change what the whole app shows without touching route params.
- **Public homepage, gated app.** `/` is a public marketing page (no data fetching) shown to signed-out visitors, per Clerk's canonical "don't gate the homepage" guidance — signed-in visitors are redirected straight to `/try-on`. Every functional page (`/profile`, `/try-on`, `/looks`, `/history`) is wrapped in a `Protected` component that redirects signed-out users to `/sign-in`.
- **Cross-account isolation** is enforced at the query layer (every `WHERE` includes the caller's active `profileId`, itself derived from the authenticated `userId`) — verified end-to-end with two separate accounts sharing zero profiles/photos/generations/looks, including 404s (not leaks) when one account's token is used against another account's resource IDs.
- **History vs. Looks**: `GET /generations` (History page) lists every generation attempt for the active profile regardless of status or save state; `GET /looks` (Looks page) is the existing saved-only view, now implicitly scoped to whichever profile is active. Both share the same underlying `generations` table; "saved" is still just a boolean column.
- **Real AI compositing via Gemini.** "Show on Me" calls Gemini's `gemini-3-pro-image-preview` ("nano banana pro") multimodal image model with two inputs — the user's reference photo (from object storage) and the garment's product photo (fetched from its retailer CDN URL) — and a prompt instructing it to composite the garment onto the person while preserving their identity. The result is uploaded back to object storage using the same `/objects/uploads/<uuid>` convention as reference photos, so the frontend renders it with the same `StorageImage` component. Provider id: `gemini-nanobanana-v1`. Uses Replit AI Integrations (billed to AI credits), no user-provided API key.
- **Generation requires both a garment image and a reference photo.** `POST /generations` takes `imageUrl` (garment/product photo) and `referencePhotoId` (FK to `reference_photos`) — both are needed to know who to composite onto. An earlier version only sent the garment image and silently ignored the selected reference photo, which was the root cause of "the preview doesn't show me" — the mock provider had made this omission invisible.
- **Saved looks are a boolean flag**, not a separate table — a `generations.saved` column, to avoid schema duplication. `GET /looks` filters generations where `saved = true`.
- **Generic retailer-agnostic product import**: `productImportAdapter.ts` accepts any HTTPS product URL (no per-retailer hostname allowlist) and extracts product details via standard JSON-LD `Product` schema and OpenGraph metadata, which most e-commerce platforms publish regardless of the underlying store software. `retailerId`/`retailerName` are derived from the page's JSON-LD brand, `og:site_name`, or the URL hostname as a fallback.
- **Product import safety without a hostname allowlist**: HTTPS-only, DNS-resolved and checked against private/loopback IP ranges on every hop, and redirects are followed manually (re-validated at each redirect) rather than via `fetch`'s automatic redirect handling — this is what keeps arbitrary-URL import safe from SSRF despite not restricting to a fixed set of retailers. Sites with heavy anti-bot protection or JS-rendered product pages may still fail to extract (timeout or missing JSON-LD); extraction failures return 422 so the frontend falls back to a manual entry form.
- **No daily generation limit** — generations are unlimited. A `usageEvents` table still records each generation for analytics, but nothing gates on it.

## Product

- Home: public marketing page explaining "Show on Me"; redirects signed-in visitors to Try-On
- Sign in / Sign up: Clerk-hosted auth flows, styled to match the app
- Profile: create/rename/switch/delete try-on profiles, plus measurements + reference photo upload/management for the active profile
- Try-On: paste a product link from any retailer (or fill a manual fallback form), pick a reference photo, generate and view a labeled preview result, save or regenerate, leave categorized feedback; failures show the specific reason and a working Retry
- History: every generation attempt for the active profile (queued/processing/completed/failed/cancelled), with retry and shop-again actions
- Looks: grid of saved try-on results for the active profile, with a clear-all action

## Known MVP limitations (intentionally scoped out for v1)

- No payments, no cross-account profile sharing, no mobile/Expo app
- No Chrome extension, no automated test suite. Product import is generic (any retailer) but relies on the target page publishing JSON-LD/OpenGraph product data — sites without it, or with strong anti-bot protection, require the manual entry fallback
- Real AI compositing quality varies by garment/photo pair; occasional artifacts are expected and surfaced honestly in the UI ("AI Preview" label + disclaimer text)

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

- Orval's Zod generator emits `zod.url()` for `format: uri` string fields, which doesn't exist in the installed zod v3 — avoid `format: uri` in OpenAPI string schemas; use plain `type: string` instead.
- pnpm `overrides` for `react`/`react-dom` must use a literal version (e.g. `"19.1.0"`), not the `$react` catalog-reference syntax — `$react` only resolves if `react` is a direct dependency of the root `package.json`, which it isn't in this template.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
