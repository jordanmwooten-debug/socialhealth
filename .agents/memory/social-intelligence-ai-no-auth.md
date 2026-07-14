---
name: social-intelligence-ai has no Clerk sign-in
description: Every AI-powered feature in the social-intelligence-ai artifact will 401 for a real first-time visitor because the frontend has no auth UI while the backend requires it.
---

`artifacts/social-intelligence-ai` has no Clerk integration (no `ClerkProvider`, not a dependency) but all `/ai/*` routes on `artifacts/api-server` (`src/routes/ai.ts`) are gated by `requireAuth` (Clerk session cookie required).

**Why:** the AI endpoints were built with `requireAuth` as a project-wide convention (from an earlier task), without adding a corresponding sign-in flow to this particular frontend. In dev, requests only succeed if the browser already carries a Clerk session cookie from another product (e.g. `aline`) on the same domain — a fragile, non-obvious coincidence, not a real fix.

**How to apply:** Any new AI-calling feature added to `social-intelligence-ai` (caption analysis, category classification, strategy generation, report summarization, etc.) should treat a 401 from `/ai/*` as an expected, user-facing case (friendly error + retry), not a bug to chase in that feature's own code. A follow-up task (#15, filed 2026-07-14) proposes adding real Clerk sign-in to this app so the AI features work for real visitors — check whether it's done before re-diagnosing this.
