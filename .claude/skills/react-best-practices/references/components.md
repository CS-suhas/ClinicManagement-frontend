# Components: structure, keys, composition, context, boundaries

## Never define a component inside another component

**Why:** the inner function is a new component type on every render of the parent. React sees a different type at that position, so it unmounts the old subtree and mounts a new one: state is lost, inputs lose focus and text, and it is slower than a normal re-render.

**Wrong:** typing loses focus whenever `Form` re-renders.

```tsx
function Form(): JSX.Element {
  const [count, setCount] = useState(0);
  function Field(): JSX.Element {
    const [text, setText] = useState("");
    return <input value={text} onChange={(e) => setText(e.target.value)} />;
  }
  return <Field />;
}
```

**Right:** declare it at module level and pass what it needs as props.

```tsx
function Field(): JSX.Element {
  const [text, setText] = useState("");
  return <input value={text} onChange={(e) => setText(e.target.value)} />;
}

function Form(): JSX.Element {
  return <Field />;
}
```

The same bug happens with components created by HOCs during render, or with `useMemo(() => styled(...))`. Calling a plain function that returns JSX (`{renderRow(item)}`) is not this bug, because it doesn't create a new component type, but such helpers can't hold state or Hooks; extract a real component once they need to.

Source: https://react.dev/learn/preserving-and-resetting-state, https://www.developerway.com/posts/react-re-renders-guide

## Keys

Keys tell React which item is which between renders. They must be **stable** and **unique among siblings**, and come from data: a database ID, or an ID generated when the item is *created*.

- **Index as key:** on insert, delete, reorder or filter, state and DOM (input values, focus, open menus) attach to the wrong row. Acceptable only for static lists that never change order or length, such as skeleton placeholder rows; say so in the `biome-ignore` reason.
- **`Math.random()` or `crypto.randomUUID()` during render:** keys never match, so every row remounts on every render.
- **`useId()` as a key:** the docs say explicitly not to.

**Wrong:**

```tsx
{appointments.map((a, i) => <AppointmentRow key={i} appointment={a} />)}
```

**Right:**

```tsx
{appointments.map((a) => <AppointmentRow key={a.id} appointment={a} />)}
```

When each item renders several sibling nodes, use `Fragment` with the key: `<Fragment key={p.id}><dt>…</dt><dd>…</dd></Fragment>`.

`key` is not passed to the component. Pass the ID separately if the component needs it.

`key` also resets state on purpose (see `state.md`).

Source: https://react.dev/learn/rendering-lists

## Composition before context

Pass JSX through `children` or named slot props instead of threading data through layers that don't use it.

**Wrong:** `Layout` and `Sidebar` only forward `user`.

```tsx
<Layout user={user} />
```

**Right:** the owner composes; the layers in between don't know about `user`.

```tsx
<Layout sidebar={<Sidebar><UserMenu user={user} /></Sidebar>}>
  <Dashboard />
</Layout>
```

**Why:** less coupling, clearer data flow, and `children` created by the parent don't re-render when the layout's own state changes (see `performance.md`).

Prefer composition over boolean-prop explosion. `<EmptyState icon={<CalendarIcon />} action={<Button>New</Button>} />` beats `showIcon`, `iconType`, `showAction`, `actionLabel` and so on.

**Compound components** (`<Tabs.Root><Tabs.List /><Tabs.Content /></Tabs.Root>`, the same pattern Radix uses) share implicit state through a private context. They give the consumer control over layout. Throw a clear error if a part is used outside its parent.

Source: https://overreacted.io/before-you-memo/, https://kentcdodds.com/blog/compound-components-with-react-hooks

## Context

Good uses: the authenticated user and roles, theme, the query client, a compound component's private state. Server data is not a good use: call the query hook where the data is needed.

### Every consumer re-renders when the value changes

Context compares the value with `Object.is`. A consumer can't subscribe to only part of the value, and `memo` doesn't stop context updates.

**Wrong:** a new object every render of the provider re-renders every consumer.

```tsx
<AuthContext value={{ user, login, logout }}>{children}</AuthContext>
```

**Right:**

```tsx
const value = useMemo(() => ({ user, login, logout }), [user, login, logout]);
return <AuthContext value={value}>{children}</AuthContext>;
```

with `login` and `logout` themselves stable (`useCallback`, or defined outside the component).

### Split by change frequency and role

Separate state from actions, so components that only call actions don't re-render on state changes. Don't build one large "AppContext".

```tsx
<TasksContext value={tasks}>
  <TasksDispatchContext value={dispatch}>{children}</TasksDispatchContext>
</TasksContext>
```

### Expose a Hook, not the raw context

```tsx
export function useAuth(): AuthValue {
  const value = use(AuthContext);
  if (value === null) throw new Error("useAuth must be used inside <AuthProvider>");
  return value;
}
```

### Provider placement

- Place providers as close as possible to the subtree that uses them.
- A provider component should take `children`. When its state changes, only consumers re-render; the `children` elements were created by the parent and are unchanged.
- React 19: render `<MyContext value={v}>` directly; `<MyContext.Provider>` is slated for deprecation.

For high-frequency, fine-grained shared state, use a store with selectors (`useSyncExternalStore`-based) rather than one context.

Source: https://react.dev/learn/passing-data-deeply-with-context, https://react.dev/learn/scaling-up-with-reducer-and-context, https://tkdodo.eu/blog/react-query-and-react-context

## Size and responsibility

From "Thinking in React":

1. Split the UI by responsibility. A component that keeps growing should become several.
2. Find the *minimal* state: not passed in as props, not unchanging, not computable.
3. Put each piece of state in the closest common owner.
4. Pass data down with props and changes up with callbacks.

More rules:

- Split along state boundaries. A region that updates often should be its own component; this is also the main performance fix.
- Name event props `onX` and handlers `handleX`. Pass the function (`onClick={handleClick}`), don't call it (`onClick={handleClick()}`).
- Prefer an explicit callback to the parent over relying on event bubbling. Call `e.stopPropagation()` / `e.preventDefault()` deliberately.
- **Always be ready to render:** a component must behave correctly however often it re-renders. If removing a `memo` breaks it, it was fragile.

Source: https://react.dev/learn/thinking-in-react, https://react.dev/learn/responding-to-events, https://overreacted.io/writing-resilient-components/

## Error boundaries

An uncaught render error unmounts the whole tree under the nearest boundary; with none, the whole app.

- Error boundaries are still class components. Write one reusable boundary (or use `react-error-boundary`).
- **Placement:** around each route/page and each independent widget (a panel, a dashboard card), plus one at the top as the last resort. Not around every small component.
- **Recovery:** reset with `key` (the route or entity ID) so the fallback doesn't stay stuck after navigation. For query errors, combine with `QueryErrorResetBoundary` (see `tanstack-query.md`).
- **Not caught:** errors in event handlers, in async code (`setTimeout`, promises), and in the boundary itself. Handle those with `try`/`catch` and error state, or TanStack Query's `error`.
- Don't wrap JSX in `try`/`catch`. It doesn't catch errors in child rendering.

Source: https://react.dev/reference/react/Component#catching-rendering-errors-with-an-error-boundary

## Suspense on the client

Suspense activates for `lazy()` components, `use(cachedPromise)`, and Suspense-enabled libraries (`useSuspenseQuery`). It does **not** detect data fetched in an effect or event handler.

- Everything inside one boundary reveals together. Nest boundaries for progressive reveal.
- Pair each Suspense boundary with an error boundary at or above it.
- Don't replace content that is already visible with a fallback: wrap navigations and filter changes in `startTransition`, or use `useDeferredValue`. Use `key` on the boundary only when it really is new content.

Source: https://react.dev/reference/react/Suspense

## Accessibility basics

- **Semantic elements:** `<button>` for actions (keyboard and focus for free), `<a href>` for navigation, `<label>` for inputs, real lists and headings in order. Don't put `onClick` on a `<div>`. Radix Themes components already render accessible markup; keep their structure intact.
- **IDs:** use `useId` for `htmlFor`, `aria-describedby` and similar. Hard-coded IDs clash when a component renders twice.
- **Focus:** manage it with refs in handlers or effects, not during render. Return focus to the trigger when a dialog closes (Radix does this by default; don't break it).
- **Don't remount focused elements.** Components defined inside components and random keys both destroy focus and caret position.
- **Announce async state:** loading and error regions should be perceivable (for example `aria-live` on a status message, `aria-busy` on a region being refreshed).
- In tests, prefer Testing Library `getByRole` queries; they fail when markup isn't accessible.

Source: https://react.dev/reference/react/useId, https://react.dev/learn/responding-to-events
