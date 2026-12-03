# Review checklist

Walk this list when auditing. Each item has a detection hint: a pattern to grep for, or what to look for while reading. A hit is a lead, not a verdict. Open the linked reference and confirm the rule really applies; several patterns have legitimate exceptions.

## What Biome already catches here

Configured in this repo's `biome.json` (Biome 2.6, `react` domain recommended plus extra rules), checked 2026-12-03:

| Problem | Biome rule |
|---|---|
| Hook called conditionally or not at top level | `useHookAtTopLevel` |
| Missing or extra Hook dependencies | `useExhaustiveDependencies` |
| Array index as key / missing key | `noArrayIndexKey`, `useJsxKeyInIterable` |
| Component defined inside a component | `noNestedComponentDefinitions`, `noComponentHookFactories` |
| Hard-coded element `id` | `useUniqueElementIds` |
| Assigning to props | `noReactPropAssignments` |
| `forwardRef` (React 19: use `ref` as a prop) | `noReactForwardRef` |
| Impure calls in render, refs read or written in render, synchronous setState in effects, derived state in effects, mutating props or hook values, incomplete memo dependencies, RHF `watch()` | `useReactCompiler` (runs React Compiler in lint mode) |
| `queryFn` returning nothing; `onMutate` after `onError`/`onSettled` | `noTanstackQueryVoidQueryFn`, `useTanstackQueryMutationPropertyOrder` |
| Floating or misused promises | `noFloatingPromises`, `noMisusedPromises` |

Still **find these by reading**:

- in-place mutation the compiler can't see, such as `.sort()` on a prop or query data passed through a helper;
- effects that set state *asynchronously* to mirror data, call parent callbacks, or react to handler-set flags (only synchronous setState is flagged);
- state structure problems (redundant, contradictory, mirrored props, objects instead of IDs);
- TanStack Query and react-hook-form usage rules beyond the two lint rules above;
- every `biome-ignore`: a suppressed rule is invisible to Biome.

## Suppressions

- [ ] **`biome-ignore lint/correctness/useExhaustiveDependencies`.** Grep: `biome-ignore lint/correctness/useExhaustiveDependencies`. Each one is a candidate design problem: work out which row of the "Removing a dependency" table applies (`effects.md`). Typical fixes: `useEffectEvent`, moving logic to a handler, `key` remount.
- [ ] **`biome-ignore lint/suspicious/noArrayIndexKey`.** Grep: `noArrayIndexKey`. Acceptable only if the list never reorders, filters or inserts (skeleton rows). "Names can repeat" is not a reason to use the index: build a stable key from data (`${name}-${occurrence}`) or from the source ID. (`components.md`)

## Effects (`effects.md`)

- [ ] **Effect that only sets state from props, state or query data.** Grep: `useEffect\(` then read for bodies that are just `set*(...)`. Derive in render instead.
- [ ] **Effect that resets state when an ID changes.** Look for `useEffect(() => { setX(initial) }, [id])`. Use `key`.
- [ ] **Effect reacting to a flag set by a handler** (`submitted`, `payload`, `shouldX`). Move the work into the handler.
- [ ] **Effect calling a parent callback** (`onChange`, `onSelect`, `onLoaded`) with local state. Call it in the handler, or make the component controlled.
- [ ] **Effect chains:** one effect's `set*` is another effect's dependency.
- [ ] **Missing cleanup:** `addEventListener`, `setInterval`, `setTimeout`, `subscribe(`, `.watch(callback)`, `new ResizeObserver`/`IntersectionObserver`, sockets without a matching cleanup return.
- [ ] **Ref guard around side effects:** grep `useRef(false)` or `if (.*Ref.current) return` inside an effect. This usually hides a missing cleanup. (`rendering-and-purity.md`, StrictMode)
- [ ] **Async effect without race handling:** `.then(set` or `await` inside `useEffect` with no `ignore` flag or `AbortController`. In this app, prefer a query.
- [ ] **Object or function dependency created during render** (`const options = {...}` above the effect that lists `options`). The effect re-runs every render.
- [ ] **`window.location`, `localStorage`, `navigator.*` read during render or as a dependency.** Use `useSyncExternalStore` or read in a handler or effect.

## State (`state.md`)

- [ ] **Props copied into state:** grep `useState\(props\.` or `useState\(\w+\)` where the argument is a prop. Is the prop meant to be initial only? If so, is it named `initialX` and is the component keyed?
- [ ] **Whole objects in selection state:** `useState<Entity | null>` for a selected row. Store the ID and derive.
- [ ] **Several booleans describing one process:** `isLoading`, `isSaving`, `isDone` side by side. Use one status, or the query and mutation status.
- [ ] **Redundant state:** a state variable that is always recomputable from others (counts, filtered lists, `fullName`).
- [ ] **State lifted higher than needed**, or duplicated in two components and synced.
- [ ] **`setX(x + 1)` where the next value depends on the previous** inside async code or repeated calls. Use updater functions.
- [ ] **Mutation of state:** `state.push`, `state.x = `, `arr.sort()` on state, then `setState(state)`.
- [ ] **Input switching controlled/uncontrolled:** `value={maybeUndefined}`. Use `?? ""`.

## Rendering and purity (`rendering-and-purity.md`)

- [ ] **Non-deterministic calls during render:** grep `Date.now\(|new Date\(\)|Math.random\(|randomUUID\(` in component bodies (not handlers). For time, use `useNow`; for IDs, `useId` or generate in a handler.
- [ ] **Mutating props or query data during render:** `.sort(` / `.reverse(` / `.splice(` / `.push(` on something not created in this render. Use `toSorted` and friends.
- [ ] **Module-level variables written during render.**
- [ ] **`setState` called during render without a previous-value guard.**

## Hooks (`hooks.md`)

- [ ] **`ref.current` in JSX or in the component body** (outside handlers and effects), except the `if (ref.current === null) ref.current = ...` lazy init.
- [ ] **`useRef(new Something())` or `useState(expensive())`** without a lazy initialiser.
- [ ] **`useCallback`/`useMemo` with no payoff:** the value goes only to DOM elements or non-memo components, and isn't a Hook dependency. Remove it (clarity), unless it's returned from a shared Hook or is a context value.
- [ ] **Memo defeated:** a `useMemo`/`useCallback` dependency that is a new object or function each render.
- [ ] **Missing memo where it matters:** an object or function passed to a `memo` component, used as a context value, or used as an effect dependency, created fresh every render.
- [ ] **Custom Hook that calls no Hooks** (named `use*`). Rename it to a plain function.
- [ ] **Lifecycle-style Hooks:** `useMount`, `useEffectOnce`, `useUpdateEffect`, `useDidUpdate`.
- [ ] **Custom Hook returning unstable functions or objects** that callers put in dependency lists.
- [ ] **`forwardRef` in new code.** Use `ref` as a prop.
- [ ] **Ref callbacks with implicit return**, or relying on the `null` call for cleanup.

## Components (`components.md`)

- [ ] **Component created during render:** an inner `function X(): JSX.Element` inside a component (Biome catches most), HOC calls in render, `useMemo(() => Component)`.
- [ ] **Keys:** index for dynamic lists, `Math.random()`/`randomUUID()`/`useId()` as key, keys that aren't unique among siblings.
- [ ] **Context value created inline:** `<X value={{ ... }}>` or `value={[a, b]}` without `useMemo`.
- [ ] **One context mixing fast-changing state and actions.**
- [ ] **Prop drilling through layers that don't use the prop**, where composition (`children`, slot props) would remove it.
- [ ] **Boolean-prop explosion** on a shared component.
- [ ] **Missing error boundary** around a route or an independent widget; no reset key.
- [ ] **`try`/`catch` around JSX.**
- [ ] **Clickable non-interactive elements:** `onClick` on `div`/`span` without role and keyboard handling. Use `button` or a Radix component.

## TanStack Query (`tanstack-query.md`)

- [ ] **Query data copied into state:** `useEffect` with `set*(data` or `set*(query.data`.
- [ ] **Hand-written `queryKey` for an endpoint Orval generates**, or a hand-written key that misses a `queryFn` input, or doesn't start with a `Resource` (so `meta.invalidates` can't reach it).
- [ ] **`refetch()` in an effect, or `enabled: false` plus `refetch()` on a button.** Drive the key from state.
- [ ] **Status checks in the wrong order:** `isPending`/`isError` checked before `data`.
- [ ] **`isPending` used for a spinner on a query that can be disabled.** Use `isLoading`.
- [ ] **Rest destructuring or spreading a query result:** `const { data, ...` or `{...query}`.
- [ ] **Manual `invalidateQueries` in components** instead of `meta.invalidates`; new resource not added to the `Resource` union.
- [ ] **`mutateAsync` without `await` inside `try`/`catch`.** Grep `mutateAsync(` and check every call site.
- [ ] **Navigation or closing UI in `useMutation`'s options** rather than in the `mutate` call (or after the awaited `mutateAsync`).
- [ ] **Optimistic cache update without `cancelQueries` or without rollback.**
- [ ] **Pagination without `placeholderData: keepPreviousData`** (the table flashes empty between pages).
- [ ] **v4 names:** `cacheTime`, `useErrorBoundary`, `keepPreviousData: true`, `onSuccess` on `useQuery`.

## Forms (`forms.md`)

- [ ] **`form.watch(` during render.** Grep `\.watch\(`. Replace with `useWatch` in a child, `useWatch({ compute })`, or `subscribe` for side effects. `watch(callback)` inside an effect with cleanup is fine.
- [ ] **Incomplete `defaultValues`**, or `undefined` defaults.
- [ ] **`useForm({ defaultValues: data })` where `data` may be undefined** on the first render.
- [ ] **`values: data` without `resetOptions: { keepDirtyValues: true }`** when the query can refetch while editing.
- [ ] **`Controller` render not passing `field.ref`** (no focus on validation errors) or `field.onBlur`.
- [ ] **`register` used on a Radix non-native input** (`Select.Root`, `Checkbox`, `Switch`, `RadioGroup`).
- [ ] **`formState` field read only inside a condition, handler or effect.**
- [ ] **`useForm<z.infer<typeof schema>>`** (single type argument with transforms, defaults or coercion).
- [ ] **`rules`/`validate` passed alongside a resolver** (ignored).
- [ ] **Submit handler not returning or awaiting the promise** (`isSubmitting` wrong; errors not mapped).

## Reporting

For each confirmed finding: severity (bug / risk / perf / clarity), `file:line`, rule, a concrete scenario showing the problem in this code, and the fix. Group duplicates ("same pattern in 6 files: …") rather than listing each separately.
