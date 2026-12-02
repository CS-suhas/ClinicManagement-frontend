---
name: test-changes
description: Add or update Vitest tests for the code changed on the current branch or in the working tree. Use before committing or opening a PR.
argument-hint: "[base ref, defaults to main]"
---

# Test the current changes

Base: `$ARGUMENTS` (if empty, `main`).

## 1. Find what changed

- `git diff --name-only <base>...HEAD` plus `git diff --name-only HEAD` and untracked files from `git status --short`.
- Ignore generated code (`src/lib/api/gen/**`, `src/lib/api/model/**`), config, styles and docs.
- For each remaining file, read the diff and decide what behaviour was added or changed.

## 2. Decide per change

For each changed behaviour, pick one:

- **Covered**: an existing test already exercises it and still passes.
- **Update**: an existing test covers it but its expectation is now outdated. Update it only if the new behaviour is clearly intended by the diff; otherwise flag it.
- **Add**: no test covers it and it is worth testing (logic, branching, dates, permissions, schemas, API error handling, form behaviour).
- **Skip**: not worth a test (pure markup, renamed variables, thin wrappers). Say why in one line.

Show this list before writing anything if there are more than 5 additions, so the user can trim it.

## 3. Write and verify

Follow `.claude/skills/add-test/SKILL.md` steps 3–4 for each **Add** and **Update**, using `.claude/skills/add-test/conventions.md`.

Then run the whole suite with `npm test` to catch tests that the change broke elsewhere.

## 4. Summarize

A short table: changed file → decision → test file. Then any failing tests you did not fix and any suspected bugs in the change.
