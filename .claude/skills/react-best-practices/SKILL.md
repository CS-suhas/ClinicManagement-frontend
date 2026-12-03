---
name: react-best-practices
description: Sourced guide to correct client-side React 19 in this frontend (hooks, effects, state, components, rendering, TanStack Query, react-hook-form + zod). Use when writing, refactoring or reviewing React components, hooks, effects, forms or queries, or when asked to audit or improve React code quality. Code that works is not necessarily correct; this skill covers the difference.
argument-hint: "[file or folder to audit]"
---

# React best practices

Target: `$ARGUMENTS`. If it names a file or folder, run an **audit**. If it is empty and you are in the middle of writing or changing React code, use the **writing** mode.

## Scope and project facts

- Client-side React 19.3 with TanStack Query 5, react-hook-form 7, zod 4 and Radix Themes 3. Next.js is only the shell: **ignore Server Components, Server Actions and Next-specific APIs** in advice and fixes.
- **No React Compiler.** Manual memoization rules apply (see `references/hooks.md`). If the compiler is enabled later, re-read the memoization sections.
- **Lint is Biome, not eslint-plugin-react-hooks.** `biome.json` turns on Biome's React Compiler check (`useReactCompiler`), which catches impure render, refs read during render, synchronous setState in effects, mutation of props and hook values, and RHF `watch()`. It doesn't catch everything (for example in-place `sort` on a prop), and suppressions hide problems from it. `references/review-checklist.md` lists what Biome covers and what still needs reading.
- Snippets in the references are short illustrations. Some inline callbacks leave out return types for readability. Real code must still pass Biome, which requires explicit return types on inline callbacks too (`(e): void => ...`).
- The project's own conventions in `CLAUDE.md` always win: Orval-generated hooks and options, `meta.invalidates` for cache invalidation, `FormDialog` + zod forms, clinic-time dates via `src/lib/datetime.ts`, function declarations with explicit return types, no comments in code.

## Mode 1: writing or changing code

Before editing, read the reference file for each area you are touching (index below). Write code that follows the rules, not code that merely makes the symptom go away. Never "fix" a warning by suppressing it: `biome-ignore` on `useExhaustiveDependencies` is almost always a design problem (see `references/effects.md`, "Removing a dependency").

## Mode 2: auditing `$ARGUMENTS`

1. Read every target file fully, plus the hooks, schemas and API wrappers it uses.
2. Walk `references/review-checklist.md` section by section. For each hit, open the linked reference to confirm the rule really applies. Several patterns have legitimate exceptions.
3. Report the findings, most severe first, grouped as:
   - **bug**: wrong behaviour now (stale data, race, lost input, wrong item updated, infinite loop).
   - **risk**: correct today but breaks under StrictMode, remount, refetch, reordering or a second instance.
   - **perf**: measurable wasted work. Do not report a perf issue without a plausible cost.
   - **clarity**: harder to read or change than it needs to be.

   For each finding give: `file:line`, the rule, why it matters in this code (a concrete scenario), and the specific fix.
4. Do not change behaviour without asking. If asked to fix: make minimal changes, then run `npm run lint`, `npm run build`, and `npx vitest run` for affected tests (use `/add-test` where coverage is missing).

## Core principles

Each line links to the reference that explains it.

1. Rendering is pure: no mutation of props, state or outer variables, no side effects, no `Date.now()` or `Math.random()` in render. (`rendering-and-purity.md`)
2. Derive values during render instead of storing and syncing them. (`state.md`)
3. Effects are only for synchronising with external systems. User-caused logic goes in event handlers. (`effects.md`)
4. Every effect has a cleanup that fully undoes its setup, and it behaves the same under StrictMode's setup, cleanup, setup cycle. (`effects.md`)
5. Dependency lists are honest. Remove a dependency by restructuring the code, never by suppressing the lint. (`effects.md`)
6. Server state lives in TanStack Query. Never copy `data` into `useState`. (`tanstack-query.md`)
7. State has one owner, as low in the tree as possible, lifted only to the closest common parent. (`state.md`)
8. Reset a subtree's state with `key`, not with an effect. (`state.md`)
9. List keys are stable IDs from data: no index for dynamic lists, no random values. (`components.md`)
10. Components are defined at module level, never inside another component. (`components.md`)
11. Memoize only for a measured slow calculation, a prop passed to a `memo` child, or a value another Hook depends on. (`hooks.md`)
12. `ref.current` is never read or written during render, except for lazy initialisation. (`hooks.md`)
13. Context is for low-frequency, cross-cutting values. Memoize or split its value. (`components.md`)
14. Forms: complete `defaultValues`, `Controller` for Radix non-native inputs, `useWatch` instead of `watch()`. (`forms.md`)
15. Error and Suspense boundaries sit around routes and independent widgets, and can be reset. (`components.md`)

## Reference index

| File | Read when |
|---|---|
| `references/rendering-and-purity.md` | Reasoning about why or when something re-renders, state snapshots, batching, StrictMode |
| `references/state.md` | Adding or restructuring state, syncing props to state, resetting, controlled vs uncontrolled, reducers |
| `references/effects.md` | Writing or reviewing any `useEffect`/`useLayoutEffect`, subscriptions, `useSyncExternalStore` |
| `references/hooks.md` | Refs, memoization, custom hooks, `useId`, transitions, `use`/`useOptimistic`/`useActionState` |
| `references/components.md` | Component structure, keys, composition, context, error and Suspense boundaries, accessibility |
| `references/performance.md` | Something is slow, or someone wants to add `memo`/`useMemo`/`useCallback` |
| `references/tanstack-query.md` | Queries, mutations, invalidation, optimistic updates, query-driven forms, query errors |
| `references/forms.md` | react-hook-form, zod schemas, `FormDialog`, Radix inputs |
| `references/review-checklist.md` | Auditing: patterns to search for, and what Biome already catches |
| `references/sources.md` | Citing or re-checking a rule; the research date and versions covered |
