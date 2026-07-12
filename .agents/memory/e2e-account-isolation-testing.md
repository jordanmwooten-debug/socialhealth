---
name: Testing multi-account isolation without browser UI
description: How to verify cross-account data isolation end-to-end via curl when the agent can't drive a real browser login/signup flow.
---

The Screenshot tool can view pages but can't click through interactive flows (OAuth, email verification, form
submission). To verify real cross-account behavior (data isolation, ownership checks, induced-failure/retry) for a
Clerk-authenticated app, mint test sessions directly against Clerk's Backend API instead:

1. `POST https://api.clerk.com/v1/users` with `email_address`, `password`, `skip_password_checks: true`,
   `skip_password_requirement: true` to create a test user without needing real email verification.
2. `POST https://api.clerk.com/v1/sessions` with `user_id` to create a session for that user.
3. `POST https://api.clerk.com/v1/sessions/{session_id}/tokens` to mint a short-lived session JWT.
4. Use that JWT as `Authorization: Bearer <jwt>` against the app's own API (e.g. via
   `$REPLIT_DEV_DOMAIN/api/...` — path-based artifact routing serves the API under `/api` on the same domain as the
   web app). `@clerk/express`'s `clerkMiddleware`/`requireAuth` accepts this Bearer JWT the same as a session cookie.
5. Repeat for a second test user to prove cross-account isolation (each account gets independently
   lazy-created rows, and cross-account access to the other user's resource IDs returns 404, not the resource).
6. Session JWTs from step 3 are very short-lived (well under 2 minutes) — re-mint a fresh token before each burst of
   requests rather than reusing one across a long polling loop.
7. Clean up afterward: `DELETE https://api.clerk.com/v1/users/{user_id}` for each test user.

**Why:** This gives fully automated, repeatable proof of per-account data isolation and retry/failure flows without
needing the user to manually click through sign-up in the browser, and without ever printing the Clerk secret key or
session tokens into chat/logs.

**How to apply:** Whenever an assigned task requires verifying multi-account behavior (isolation, ownership,
per-account limits) on a Clerk-authenticated app, prefer this approach over asking the user to test manually.
