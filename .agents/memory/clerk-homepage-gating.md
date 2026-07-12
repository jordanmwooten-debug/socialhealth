---
name: Clerk homepage gating
description: How to reconcile "gate the whole app" auth requests with Clerk's canonical public-homepage guidance.
---

When a task asks to gate an app's functional pages behind auth (e.g. "the whole app should require sign-in"), do not
interpret that literally as gating `/` itself. The clerk-auth skill's canonical Home Route Behavior requires `/` to
remain a public marketing page with no data fetching, shown to signed-out visitors.

**Resolution pattern that satisfies both:**
- `/` renders a public marketing page (no queries/data fetching on it).
- Signed-in visitors hitting `/` are redirected straight to the app's main authenticated route (e.g. `/dashboard`,
  `/try-on`).
- Every functional/data-bearing route is wrapped in a `Protected`-style component that redirects signed-out users to
  `/sign-in`.

**Why:** Following the task's literal phrasing (redirect signed-out `/` visitors to `/sign-in`) contradicts the
platform's canonical Clerk integration guidance and produces a worse product (no discoverable marketing page, users
can't see what the app does before signing up). The reconciled pattern above satisfies the spirit of "gate the app"
while keeping the homepage public.

**How to apply:** Whenever a task's auth requirements mention gating "the whole app" or "everything", re-check
against the clerk-auth skill before implementing a literal full gate — flag any deviation from the literal request in
`drift_reason` when completing the task.
