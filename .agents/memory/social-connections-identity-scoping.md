---
name: Social connections dual identity scoping (session + user)
description: How social_connections rows move from anonymous-session scoping to Clerk-user scoping without requiring the frontend sign-in to exist yet.
---

`social_connections` rows can be scoped by an anonymous session cookie (`sessionId`, always present) or a Clerk `userId` (present once any Clerk session exists for that request, via a non-blocking `optionalAuth` middleware — no requireAuth, since this app has no sign-in UI of its own yet per `social-intelligence-ai-no-auth.md`).

**Why:** the app-level sign-in flow (Task #15) doesn't have to land first for the backend to be ready — `optionalAuth` picks up a userId whenever a Clerk session already exists (e.g. shared across products on the same domain), and `linkSessionToUser` migrates that session's anonymous rows to the user the first time both are seen together.

**How to apply / pitfall hit:** a plain "look up by sessionId" must exclude rows where `userId` is already set — otherwise a signed-out visitor (or someone else sharing that browser) can still see a previous user's now-linked connection just because the session cookie matches. The session-scoped unique constraint must also be a **partial** unique index (`WHERE user_id IS NULL`), not a plain one, or a later anonymous upsert for that session collides with (and can overwrite) the already-linked row. Postgres then requires `onConflictDoUpdate`'s `targetWhere` to repeat that same predicate to pick the partial index as the arbiter.
