---
name: Settings-driven module constants
description: How to make a hardcoded business-logic constant (threshold, formula basis) user-configurable with minimal call-site churn.
---

When a feature needs to turn a previously-hardcoded constant (e.g. a confidence threshold, a metric-formula basis)
into a user-configurable setting, avoid threading a new parameter through every call site. Instead:

1. Keep a module-level variable in the file that owns the logic, with a `DEFAULT_*` constant as the fallback.
2. Add a getter/setter pair (e.g. `getHighConfidenceThreshold()` / `setEngagementRateBasis()`).
3. Have the settings-persistence module (localStorage-backed) call the setter on load/save, and call an
   `initSettings()` bootstrap once at app startup to sync persisted value into the module state.
4. Existing call sites that used the old constant directly keep working unchanged if the consuming function reads
   the getter internally by default, with an optional override parameter for callers that need to pass an
   explicit value (e.g. previewing a different threshold without saving it).

**Why:** This changes behavior for every existing caller with a single-function edit instead of a wide refactor,
and keeps the persisted-settings concern decoupled from the business-logic module's public API.

**How to apply:** Used for engagement-rate basis (`metrics.ts`) and classification confidence threshold
(`aiClassification.ts`) in the social-intelligence-ai artifact; reusable whenever a Settings page needs to expose
a previously-hardcoded computation knob.
