---
name: TS project-reference stale dist causes false "no exported member"
description: A composite/project-referenced package's stale dist/*.d.ts can make tsc report a real, present export as missing in the consuming package.
---

When a package (e.g. one under `lib/`) has `"composite": true` and is listed in another package's tsconfig `"references"`, plain `tsc --noEmit -p .` in the consumer resolves imports against that package's **built `dist/*.d.ts` declaration files**, not its `src` — even though the package's `package.json` `"exports"` field points at `./src/index.ts` for runtime/bundler resolution.

**Why:** TS project references redirect type-checking to declaration output for composite dependencies. If `dist/` was built before new exports (functions, types) were added to `src/generated/*`, the consumer sees `TS2305: Module has no exported member 'X'` for a symbol that clearly exists in the source — and the error look like it's about the *importing* file, wasting time debugging the wrong side.

**How to apply:** If tsc says a member doesn't exist but you can see it in the dependency's source, first check whether the dependency is a composite/referenced package with a `dist` folder, and whether that `dist/*.d.ts` actually contains the symbol (`grep` it). If not, rebuild it (`cd lib/<pkg> && rm -rf dist && pnpm exec tsc -b .`) before assuming the consumer's code is wrong. This is generated-API-client-specific in this project (`lib/api-client-react`, `lib/api-zod`) since their `dist` is checked into the workspace but not auto-rebuilt on every `src` change.
