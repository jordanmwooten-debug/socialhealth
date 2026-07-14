---
name: api-server router mount order and blanket requireAuth
description: Why an unauthenticated request to one api-server route can get 401'd by a completely different, unrelated router's auth check.
---

In `artifacts/api-server/src/routes/index.ts`, sub-routers are mounted with
`router.use(subRouter)` — no path prefix. Several sub-routers (profile,
profiles, products, generations, feedback) apply `subRouter.use(requireAuth)`
with no path scoping either.

**Why this matters:** Express dispatches every incoming request through each
mounted sub-router in registration order until one sends a response. A
sub-router's unscoped `.use(requireAuth)` runs for *every* request forwarded
into it, not just requests matching that sub-router's own routes. Since
`requireAuth` sends a 401 directly (no `next()`) when unauthenticated, the
*first* auth-gated router in the mount order silently intercepts and 401s
requests meant for a completely different, later-mounted router — even one
that itself has no auth requirement (e.g. `/ai/*`, which has no `security` in
the OpenAPI spec and is consumed by frontends like Social Intelligence AI that
have no Clerk session at all).

**How to apply:** Any router meant to be reachable without a Clerk session
must be mounted *before* the first router that does a blanket
`router.use(requireAuth)`. When adding a new public router, check
`routes/index.ts` mount order, not just the new router's own file — it is not
sufficient to omit `requireAuth` from the new router alone. If you see a
mysterious `{"error":"Unauthorized"}` 401 on a route whose own handler has no
auth check, suspect this mount-order footgun before anything else.
