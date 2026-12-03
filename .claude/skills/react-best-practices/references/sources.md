# Sources

Researched 2026-12-03. Covers React 19.3, TanStack Query 5.108, react-hook-form 7.92, zod 4.6 (the installed versions). Version-specific API details (mutation callback context, `useWatch` `compute`, `subscribe`) were checked against the installed type definitions in `node_modules`.

If a rule here seems to contradict current docs, re-check the source and update the reference file.

## React official docs

**Learn**

- Render and Commit: https://react.dev/learn/render-and-commit
- Keeping Components Pure: https://react.dev/learn/keeping-components-pure
- State as a Snapshot: https://react.dev/learn/state-as-a-snapshot
- Queueing a Series of State Updates: https://react.dev/learn/queueing-a-series-of-state-updates
- Choosing the State Structure: https://react.dev/learn/choosing-the-state-structure
- Sharing State Between Components: https://react.dev/learn/sharing-state-between-components
- Preserving and Resetting State: https://react.dev/learn/preserving-and-resetting-state
- Extracting State Logic into a Reducer: https://react.dev/learn/extracting-state-logic-into-a-reducer
- Passing Data Deeply with Context: https://react.dev/learn/passing-data-deeply-with-context
- Scaling Up with Reducer and Context: https://react.dev/learn/scaling-up-with-reducer-and-context
- Rendering Lists: https://react.dev/learn/rendering-lists
- Responding to Events: https://react.dev/learn/responding-to-events
- Thinking in React: https://react.dev/learn/thinking-in-react
- Referencing Values with Refs: https://react.dev/learn/referencing-values-with-refs
- Synchronizing with Effects: https://react.dev/learn/synchronizing-with-effects
- You Might Not Need an Effect: https://react.dev/learn/you-might-not-need-an-effect
- Lifecycle of Reactive Effects: https://react.dev/learn/lifecycle-of-reactive-effects
- Separating Events from Effects: https://react.dev/learn/separating-events-from-effects
- Removing Effect Dependencies: https://react.dev/learn/removing-effect-dependencies
- Reusing Logic with Custom Hooks: https://react.dev/learn/reusing-logic-with-custom-hooks

**Reference**

- Rules of Hooks: https://react.dev/reference/rules/rules-of-hooks
- Components and Hooks must be pure: https://react.dev/reference/rules/components-and-hooks-must-be-pure
- StrictMode: https://react.dev/reference/react/StrictMode
- memo: https://react.dev/reference/react/memo
- useMemo: https://react.dev/reference/react/useMemo
- useCallback: https://react.dev/reference/react/useCallback
- useRef: https://react.dev/reference/react/useRef
- useReducer: https://react.dev/reference/react/useReducer
- useId: https://react.dev/reference/react/useId
- useEffectEvent: https://react.dev/reference/react/useEffectEvent
- useLayoutEffect: https://react.dev/reference/react/useLayoutEffect
- useSyncExternalStore: https://react.dev/reference/react/useSyncExternalStore
- useTransition: https://react.dev/reference/react/useTransition
- useDeferredValue: https://react.dev/reference/react/useDeferredValue
- use: https://react.dev/reference/react/use
- useOptimistic: https://react.dev/reference/react/useOptimistic
- useActionState: https://react.dev/reference/react/useActionState
- Suspense: https://react.dev/reference/react/Suspense
- Error boundaries: https://react.dev/reference/react/Component#catching-rendering-errors-with-an-error-boundary
- Ref callbacks: https://react.dev/reference/react-dom/components/common#ref-callback
- eslint-plugin-react-hooks rules (used here as a list of what to check by hand): https://react.dev/reference/eslint-plugin-react-hooks
- incompatible-library lint: https://react.dev/reference/eslint-plugin-react-hooks/lints/incompatible-library
- set-state-in-effect lint: https://react.dev/reference/eslint-plugin-react-hooks/lints/set-state-in-effect

**Release posts**

- React 19: https://react.dev/blog/2024/12/05/react-19
- React 19 upgrade guide: https://react.dev/blog/2024/04/25/react-19-upgrade-guide
- React 19.2: https://react.dev/blog/2025/10/01/react-19-2
- React Compiler 1.0: https://react.dev/blog/2025/10/07/react-compiler-1
- React 19.3: https://react.dev/blog/2026/09/09/react-19-3

## Articles

- Dan Abramov, A Complete Guide to useEffect: https://overreacted.io/a-complete-guide-to-useeffect/
- Dan Abramov, Before You memo(): https://overreacted.io/before-you-memo/
- Dan Abramov, Writing Resilient Components: https://overreacted.io/writing-resilient-components/
- Kent C. Dodds, Don't Sync State. Derive It!: https://kentcdodds.com/blog/dont-sync-state-derive-it
- Kent C. Dodds, State Colocation will make your React app faster: https://kentcdodds.com/blog/state-colocation-will-make-your-react-app-faster
- Kent C. Dodds, When to useMemo and useCallback: https://kentcdodds.com/blog/usememo-and-usecallback
- Kent C. Dodds, Compound Components with React Hooks: https://kentcdodds.com/blog/compound-components-with-react-hooks
- Josh Comeau, Why React Re-Renders: https://www.joshwcomeau.com/react/why-react-re-renders/
- Josh Comeau, Understanding useMemo and useCallback: https://www.joshwcomeau.com/react/usememo-and-usecallback/
- Mark Erikson, A (Mostly) Complete Guide to React Rendering Behavior: https://blog.isquaredsoftware.com/2020/05/blogged-answers-a-mostly-complete-guide-to-react-rendering-behavior/
- Nadia Makarevich, React re-renders guide: https://www.developerway.com/posts/react-re-renders-guide
- TkDodo, The Useless useCallback: https://tkdodo.eu/blog/the-useless-use-callback

## TanStack Query

- Important Defaults: https://tanstack.com/query/v5/docs/framework/react/guides/important-defaults
- Dependent Queries: https://tanstack.com/query/v5/docs/framework/react/guides/dependent-queries
- Disabling Queries: https://tanstack.com/query/v5/docs/framework/react/guides/disabling-queries
- Optimistic Updates: https://tanstack.com/query/v5/docs/framework/react/guides/optimistic-updates
- Suspense: https://tanstack.com/query/v5/docs/framework/react/guides/suspense
- TkDodo, Practical React Query: https://tkdodo.eu/blog/practical-react-query
- TkDodo, Effective React Query Keys: https://tkdodo.eu/blog/effective-react-query-keys
- TkDodo, The Query Options API: https://tkdodo.eu/blog/the-query-options-api
- TkDodo, Creating Query Abstractions: https://tkdodo.eu/blog/creating-query-abstractions
- TkDodo, React Query Data Transformations: https://tkdodo.eu/blog/react-query-data-transformations
- TkDodo, React Query Selectors, Supercharged: https://tkdodo.eu/blog/react-query-selectors-supercharged
- TkDodo, React Query Render Optimizations: https://tkdodo.eu/blog/react-query-render-optimizations
- TkDodo, Status Checks in React Query: https://tkdodo.eu/blog/status-checks-in-react-query
- TkDodo, Placeholder and Initial Data: https://tkdodo.eu/blog/placeholder-and-initial-data-in-react-query
- TkDodo, Mastering Mutations: https://tkdodo.eu/blog/mastering-mutations-in-react-query
- TkDodo, Automatic Query Invalidation after Mutations: https://tkdodo.eu/blog/automatic-query-invalidation-after-mutations
- TkDodo, Concurrent Optimistic Updates: https://tkdodo.eu/blog/concurrent-optimistic-updates-in-react-query
- TkDodo, React Query and Forms: https://tkdodo.eu/blog/react-query-and-forms
- TkDodo, React Query Error Handling: https://tkdodo.eu/blog/react-query-error-handling
- TkDodo, React Query and React Context: https://tkdodo.eu/blog/react-query-and-react-context
- TkDodo, Testing React Query: https://tkdodo.eu/blog/testing-react-query

## react-hook-form and zod

- useForm: https://react-hook-form.com/docs/useform
- formState: https://react-hook-form.com/docs/useform/formstate
- reset: https://react-hook-form.com/docs/useform/reset
- subscribe: https://react-hook-form.com/docs/useform/subscribe
- useWatch: https://react-hook-form.com/docs/usewatch
- Controller: https://react-hook-form.com/docs/usecontroller/controller
- Resolvers: https://github.com/react-hook-form/resolvers
- zod 4 changelog: https://zod.dev/v4/changelog
