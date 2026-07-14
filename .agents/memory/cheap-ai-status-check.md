---
name: Cheap AI-configured status check
description: Pattern for showing "AI connected" status on a Settings page without spending a billed AI request.
---

When a Settings/health page needs to show whether an AI integration (e.g. Gemini via Replit AI Integrations) is
usable, don't probe it with a real generate call just to check connectivity — that bills the user for every
page load.

Instead, add a dedicated endpoint (e.g. `GET /ai/status`) that only checks whether the required config is present
(env vars like the integration's API key/base URL are set) and returns a cheap `{ configured: boolean, message? }`.
The frontend calls this on the Settings page to render a badge; real AI calls still happen lazily elsewhere.

**Why:** A "is AI working" check is expected to be instant and free; users will load Settings repeatedly.

**How to apply:** Add the status route next to the existing AI routes in the API server, wire an OpenAPI schema/
generated hook for it, and consume it from a query hook (e.g. `useGetAiStatus()`) on the settings page.
