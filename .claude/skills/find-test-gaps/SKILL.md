---
name: find-test-gaps
description: Find and rank untested code that is most worth testing in this frontend. Use when asked where to add tests, what is untested, or for testing opportunities.
argument-hint: "[path or feature, defaults to src/]"
allowed-tools: Read, Glob, Grep, Bash(git log:*), Bash(git diff:*), Bash(npx vitest list:*)
---

# Find testing opportunities

Scope: `$ARGUMENTS` (if empty, all of `src/`). This is read-only: report, do not write tests.

First read `.claude/skills/add-test/conventions.md` for the stack and what is out of scope.

## 1. Inventory

- List existing tests (`src/**/*.test.{ts,tsx}`) and which source files they cover.
- List candidate source files in scope. Skip `src/lib/api/gen/**`, `src/lib/api/model/**`, `src/app/**/page.tsx`, `layout.tsx`, and pure re-export files.

## 2. Score each untested unit

Look at functions and components, not just files. Score on:

- **Risk**: date/time-zone math (`src/lib/datetime.ts` and its callers), role and route access (`src/features/auth/permissions.ts`), money (`src/lib/money.ts`), zod schemas with refinements or cross-field rules, API error mapping (`src/lib/api/fetcher.ts`), cache invalidation (`src/lib/query-client.ts`), branching UI logic (status-dependent actions, role-gated buttons, multi-step onboarding in `src/features/onboarding/steps.ts`).
- **Bug history**: `git log --oneline -- <file>` and look for `fix:` commits. Files with past fixes rank higher.
- **Testability**: pure functions are cheap (unit test); components with forms or mutations are medium (component test with MSW); anything needing a real browser or Keycloak is out of scope here.
- **Size and branching**: more branches and edge cases means more value.

## 3. Report

Output a ranked table, highest value first, at most 15 rows:

| # | Target (`file:line` + symbol) | Kind (unit / component) | Why it matters | Key cases to cover |

Then:

- **Quick wins**: the top 3 that are pure functions, with a one-line command each, e.g. `/add-test src/lib/datetime.ts clinicDateKey`.
- **Prerequisites**: anything missing for the higher-effort items (e.g. component-test dependencies or a `src/test/render.tsx` wrapper not set up yet).
- **Skipped on purpose**: one line on what you left out and why.

Keep the report concise. Do not pad it with low-value targets.
