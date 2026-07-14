---
name: AI endpoint schema narrower than feature spec
description: When a task's "done looks like" checklist asks for fields an existing/out-of-scope AI endpoint doesn't return
---

When a feature brief lists deliverables (e.g. posting times, CTAs, experiment ideas, metrics to monitor) that exceed what an existing AI endpoint's response schema provides, and modifying that endpoint is out of scope (owned by another task), compute the extra fields client-side from local historical data (heuristics/rules) instead of blocking on the endpoint.

**Why:** In social-intelligence-ai, `/ai/generate-strategy` and `/ai/summarize-report` return a narrower schema than the Content Strategy task's checklist required. The server routes were explicitly owned by a separate task, so extending them wasn't an option.

**How to apply:** Split every deliverable into "data-supported" (computed from the loaded dataset via existing analysis helpers) vs. "general/heuristic suggestion" (rule-based, not derived from data) and label each clearly in the UI. Fold extra planning context (goals, required categories, campaign themes, important dates) into the endpoint's existing freeform text field (e.g. `goals`) rather than inventing new request fields.
