# Hooks: rules, refs, memoization and custom Hooks

## Rules of Hooks

Call Hooks only at the top level of a function component or custom Hook, before any early `return`. Never call them in conditions, loops, event handlers, callbacks (including those passed to `useMemo`, `useReducer` or `useEffect`), or `try`/`catch`/`finally`.

**Why:** React matches Hook state by call order. A conditional call shifts every later Hook onto the wrong state slot.

**Wrong:**

```tsx
function PatientBadge({ id }: { id: string | null }): JSX.Element | null {
  if (id === null) return null;
  const { data } = useGetPatient(id);
  return <Badge>{data?.name}</Badge>;
}
```

**Right:** call the Hook unconditionally and disable the query instead (see `tanstack-query.md`), or split into a parent that checks and a child that queries.

```tsx
function PatientBadge({ id }: { id: string | null }): JSX.Element | null {
  if (id === null) return null;
  return <LoadedPatientBadge id={id} />;
}
```

**Exception:** `use(promise)` and `use(context)` may be called conditionally and in loops (not in `try`/`catch`).

Biome's `useHookAtTopLevel` catches most violations.

Source: https://react.dev/reference/rules/rules-of-hooks

## Refs vs state

If a value affects what is rendered, it's state. If it doesn't (timer IDs, DOM nodes, imperative instances, "previous value" bookkeeping used only in handlers), it's a ref.

**Never read or write `ref.current` during render**, except for lazy initialisation.

**Why:** React doesn't track ref changes. A ref read during render shows a stale value, and behaves unpredictably when React renders without committing.

**Wrong:** the number never updates on screen.

```tsx
function Clicks(): JSX.Element {
  const count = useRef(0);
  return <Button onClick={() => { count.current++; }}>{count.current}</Button>;
}
```

**Right:** it's displayed, so it's state.

```tsx
function Clicks(): JSX.Element {
  const [count, setCount] = useState(0);
  return <Button onClick={() => setCount((c) => c + 1)}>{count}</Button>;
}
```

**Right:** refs read and written in handlers and effects.

```tsx
function handleStart(): void {
  clearInterval(intervalRef.current);
  intervalRef.current = setInterval(() => setNow(Date.now()), 10);
}
```

**Lazy initialisation**, the one allowed render-time read and write:

```tsx
const playerRef = useRef<VideoPlayer | null>(null);
if (playerRef.current === null) playerRef.current = new VideoPlayer();
```

`useRef(new VideoPlayer())` would construct a new player on every render and throw it away.

Source: https://react.dev/learn/referencing-values-with-refs, https://react.dev/reference/react/useRef

### `ref` as a prop (React 19)

Function components receive `ref` as an ordinary prop. Don't use `forwardRef` in new code; it is slated for deprecation.

```tsx
function SearchInput({ ref, ...props }: ComponentProps<"input">): JSX.Element {
  return <input ref={ref} {...props} />;
}
```

### Ref callbacks and cleanup (React 19)

A ref callback can return a cleanup function, which React calls when the element detaches. StrictMode runs an extra attach, cleanup, attach cycle to check it.

- Use a block body. An arrow with an implicit return (`ref={(el) => (node = el)}`) returns a value, which TypeScript now rejects.
- An inline ref callback is a new function each render, so React detaches and reattaches it each render. If the setup is expensive, hoist the callback or memoize it with `useCallback`.

**Wrong:** the old null-check style; cleanup depends on React calling with `null`, which is being phased out.

```tsx
<div ref={(node) => { if (node) observer.observe(node); else observer.disconnect(); }} />
```

**Right:**

```tsx
const measureRef = useCallback(
  (node: HTMLDivElement) => {
    const observer = new ResizeObserver(() => onResize(node.getBoundingClientRect().width));
    observer.observe(node);
    return () => observer.disconnect();
  },
  [onResize],
);
```

Source: https://react.dev/reference/react-dom/components/common#ref-callback, https://react.dev/blog/2024/12/05/react-19

## Memoization (this app has no React Compiler)

Memoization is a performance optimisation, never a correctness tool. If the code breaks without `useMemo`/`useCallback`, there's a bug underneath (usually an effect with the wrong dependencies). Fix that instead.

`useMemo`/`useCallback` pay off in exactly three cases:

1. **The calculation is measurably slow** (about 1 ms or more per interaction, measured with `console.time` in a production build) and its inputs rarely change.
2. **The value or function is a prop of a `memo`-wrapped component.**
3. **The value or function is a dependency of another Hook** (an effect, another `useMemo`, a TanStack Query `select`).

Anywhere else they add cost and noise.

**Wrong:** `<button>` doesn't care whether `onClick` is stable.

```tsx
const handleToggle = useCallback(() => setOpen((o) => !o), []);
return <Button onClick={handleToggle}>Toggle</Button>;
```

**Right:**

```tsx
return <Button onClick={() => setOpen((o) => !o)}>Toggle</Button>;
```

**Wrong:** an object created during render as a dependency defeats the memo; it recomputes every render.

```tsx
const options = { mode: "whole-word", text };
const results = useMemo(() => search(all, options), [all, options]);
```

**Right:**

```tsx
const results = useMemo(() => search(all, { mode: "whole-word", text }), [all, text]);
```

**A single unmemoized link breaks the chain.** If a memoized value depends on a prop that is a new object every render, the memo never hits. Check upstream before adding more memoization.

**Keep memoized callbacks stable with updater functions**, so state drops out of the dependencies:

```tsx
const addTodo = useCallback((text: string) => {
  setTodos((ts) => [...ts, { id: crypto.randomUUID(), text }]);
}, []);
```

**Try structural fixes before memoizing** (see `performance.md`): accept JSX as `children`, move state down, keep render pure, remove effect-driven state chains.

Reasonable places to memoize pre-emptively: functions and objects returned from shared custom Hooks (consumers may put them in dependency lists), and context provider values.

Source: https://react.dev/reference/react/useMemo, https://react.dev/reference/react/useCallback, https://kentcdodds.com/blog/usememo-and-usecallback, https://tkdodo.eu/blog/the-useless-use-callback, https://www.joshwcomeau.com/react/usememo-and-usecallback/

**If React Compiler is enabled later:** write plain code in new components and use `useMemo`/`useCallback` only as escape hatches (mainly to keep an effect dependency stable). Leave existing memoization in place unless tests cover the change; removing it can change how often effects fire. Source: https://react.dev/blog/2025/10/07/react-compiler-1

## Custom Hook design

1. **Use the `use` prefix only if the function calls Hooks.** A plain function can be called conditionally; a Hook can't.

   **Wrong:** `function useSorted(items: Item[]): Item[] { return items.toSorted(byName); }`

   **Right:** `function sortByName(items: Item[]): Item[] { return items.toSorted(byName); }`

2. **Hooks share stateful logic, not state.** Every call gets its own state. To share actual state, lift it up, put it in context, or use the query cache.

3. **No lifecycle wrappers** like `useMount`, `useEffectOnce` or `useUpdateEffect`. They hide dependencies from the linter, which then can't catch stale closures.

   **Wrong:**

   ```tsx
   function useMount(fn: () => void): void {
     useEffect(() => {
       fn();
     }, []);
   }
   ```

   **Right:** a Hook named for its purpose, with honest dependencies inside: `useChatRoom({ serverUrl, roomId })`, `useOnlineStatus()`, `useMediaQuery(query)`.

4. **Name Hooks for concrete use cases** (`usePatientList`, `useNow`, `usePagedSearch`), not generic wrappers. Don't extract a Hook that only wraps one `useState`.

5. **Wrap effects in well-named Hooks.** It documents intent and lets you swap the implementation (for example to `useSyncExternalStore`) without touching callers.

6. **Accept reactive values as arguments**, so the Hook's effects re-synchronise when they change.

7. **Accept callbacks without forcing callers to memoize them.** Wrap them internally with `useEffectEvent`:

   ```tsx
   function useInterval(callback: () => void, delay: number): void {
     const onTick = useEffectEvent(callback);
     useEffect(() => {
       const id = setInterval(() => onTick(), delay);
       return () => clearInterval(id);
     }, [delay]);
   }
   ```

8. **Return stable values** from shared Hooks: wrap returned functions in `useCallback` and returned objects in `useMemo`, so consumers can use them as dependencies or `memo` props. `setState` and `dispatch` are already stable.

9. **Don't create components or Hooks inside components or factory functions.** A component created during render is a new type every render: it remounts and loses state.

Source: https://react.dev/learn/reusing-logic-with-custom-hooks

## `useId`

- Use it for accessibility attributes: `htmlFor`/`id`, `aria-describedby`, `aria-labelledby`, `aria-controls`.
- Call it once per component and add suffixes for related elements: `` `${id}-hint` ``.
- **Never** use it for list keys or cache keys. Those come from data.
- Don't replace it with a module-level counter; render order can differ between server and client.
- The generated prefix changed to `_r_` in React 19.2. Tests and CSS selectors must not depend on its format.

Source: https://react.dev/reference/react/useId

## Transitions and deferred values

**`useTransition`** marks a state update as non-urgent and gives you `isPending`.

- Updates inside `startTransition` must be synchronous. After an `await`, wrap the next state update in `startTransition` again.
- Never drive a text input's value through a transition. Keep the input state urgent, and defer the expensive part.
- Use it when you own the setter.

**`useDeferredValue`** gives a lagging copy of a value so a slow child can render it in the background.

- Use it when the value comes from props or another Hook.
- It only helps if the slow child is wrapped in `memo`.
- It is not a debounce and doesn't reduce network requests. For search inputs that hit the API, debounce the query key instead (see `src/hooks/use-paged-search.ts`).

Source: https://react.dev/reference/react/useTransition, https://react.dev/reference/react/useDeferredValue

## `use`, `useOptimistic`, `useActionState`

These work client-side with any async function.

- **`use(promise)`**: the promise must be cached (created in an event handler, a parent's `useState(() => load())`, or a library). A promise created during render suspends forever. Errors go to an error boundary, not `try`/`catch`. In this app, server data comes through TanStack Query, so `use(promise)` is rarely needed; `use(Context)` is a fine replacement for `useContext` and may be called after an early return.
- **`useOptimistic`**: the setter must be called inside a transition or action, or the value reverts immediately. In this app, prefer TanStack Query's optimistic patterns (see `tanstack-query.md`).
- **`useActionState` / `useFormStatus` / `<form action>`**: valid client-side, but this project's standard is react-hook-form + zod through `FormDialog`. Don't introduce a second form style without a reason.

Source: https://react.dev/reference/react/use, https://react.dev/reference/react/useOptimistic, https://react.dev/reference/react/useActionState
