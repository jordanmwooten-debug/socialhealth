---
name: Prefilled value missing from checkbox/select options list
description: A saved default value silently fails to appear as selected when the options list is derived only from live data, not from the default itself.
---

If a form's checkbox/select options are derived dynamically (e.g. "platforms seen in this dataset"), and a
separate feature prefills the form's *value* with a user-configured default that isn't guaranteed to be in that
derived list (e.g. a "default platform" from Settings that the current dataset never used), the value gets set
internally but renders as nothing — there's no checkbox/option to show it as checked.

**Why:** Options lists built from `Array.from(new Set(dataset.map(...)))`-style derivation only ever contain
values actually observed in the data; a settings-driven default is independent of that data and can easily fall
outside it. This bug is easy to miss in manual testing if you only test with the default already present in your
sample dataset.

**How to apply:** When wiring a settings-driven default into a component whose options come from live data, union
the current value into the options list shown (e.g. `[...liveOptions, ...currentValue].dedupe()`), not just the
live-derived list. Caught via an e2e testing subagent that used a dataset without the configured default platform.
