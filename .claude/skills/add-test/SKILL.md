---
name: add-test
description: Write Vitest tests for a given file, function or component in this frontend, following the project's testing conventions, then run them.
argument-hint: "<file path> [function/component name or behaviour to cover]"
---

# Add a test

Target: `$ARGUMENTS`. If it is empty or ambiguous, ask which file or behaviour to test (or suggest running `/find-test-gaps`).

## 1. Prepare

- Read `.claude/skills/add-test/conventions.md` and follow it.
- Read the target source fully, plus the types, schemas and helpers it uses. For anything calling the API, find the matching handlers in `src/lib/api/gen/<tag>/<tag>.msw.ts`.
- Check whether a test file already exists next to the source. If it does, extend it rather than creating a second one, and do not duplicate cases already covered.
- Check `git log --oneline -- <file>` for `fix:` commits and make sure the fixed behaviour has a regression case.

## 2. Plan cases

Before writing, list the cases briefly: the normal path, each branch, boundaries, invalid input, and error responses for API-backed code. For a zod schema, cover both what it accepts and what it rejects (with the expected field). For permissions, cover every role. For dates, cover clinic-midnight and other zone edges.

## 3. Write

- Colocated file: `<source>.test.ts` or `.test.tsx`.
- Component tests need jsdom and Testing Library. Install them if missing and create `src/test/render.tsx` as described in the conventions.
- If the code turns out to be hard to test (hidden `Date.now()`, module-level side effects), test it as it is where you can. Do not refactor the source unless the user asks; note the problem in the summary instead.

## 4. Verify

1. `npx vitest run <test file>`. All tests must pass.
2. For date-related tests, also run with `TZ=UTC` and `TZ=America/New_York`.
3. Check the test can fail: temporarily break one asserted behaviour in the source (or the expected value), confirm the test fails, then revert. Do this for at least one key case.
4. `npx biome check --write <test files>`, then `npx biome check <test files>` must be clean.

If a test fails because the **source** looks wrong, do not change the assertion to match. Stop and report it as a likely bug with the input, the expected result and the actual result.

## 5. Summarize

The files written, the cases covered (one line each), anything installed, and any suspected bugs or untested branches left.
