# Performance

**Measure first.** Use the React DevTools Profiler ("Why did this render?") and, since React 19.2, the React tracks in the Chrome Performance panel. Measure a production build (`npm run build && npm run start`) with CPU throttling; development builds are much slower and include StrictMode double renders.

Don't report or "fix" a performance issue without a plausible cost. Re-rendering a small component is cheap.

## Order of tools

### 1. Fix the design

Most render storms come from correctness problems:

- effects that set state (derived state, effect chains): see `effects.md`;
- effects with unstable dependencies re-running every render;
- impure render;
- server data copied into state, causing double renders: see `tanstack-query.md`.

### 2. Move state down

Put fast-changing state in the smallest component that needs it.

**Wrong:** typing re-renders the expensive table.

```tsx
function PatientsPage(): JSX.Element {
  const [term, setTerm] = useState("");
  return (
    <>
      <TextField.Root value={term} onChange={(e) => setTerm(e.target.value)} />
      <ExpensiveTable />
    </>
  );
}
```

**Right:**

```tsx
function PatientsPage(): JSX.Element {
  return (
    <>
      <SearchBox />
      <ExpensiveTable />
    </>
  );
}
```

### 3. Lift content up (pass `children`)

If the stateful part wraps the expensive part, pass the expensive part as `children`. The element was created by the parent, so it is the same object when the wrapper's state changes, and React skips it.

```tsx
function Highlighter({ children }: { children: ReactNode }): JSX.Element {
  const [color, setColor] = useState("red");
  return (
    <div style={{ color }}>
      <ColorPicker value={color} onChange={setColor} />
      {children}
    </div>
  );
}

<Highlighter>
  <ExpensiveTree />
</Highlighter>
```

Source: https://overreacted.io/before-you-memo/

### 4. `memo` plus stable props

Worth it only when a component re-renders often with the same props *and* its render is expensive.

- `memo` is defeated by a new object, array, function or JSX `children` in any prop. Stabilise them with `useMemo`/`useCallback` (this is one of the three valid reasons, see `hooks.md`).
- `memo` doesn't stop re-renders from the component's own state or from a context it reads.
- A custom `arePropsEqual` must compare function props too, or handlers go stale. Avoid deep equality; it can cost more than the render.

Source: https://react.dev/reference/react/memo

### 5. Concurrency

- `useDeferredValue` keeps an input responsive while a slow list renders the lagging value (only with a `memo` child).
- `startTransition` / `useTransition` mark non-urgent updates such as tab switches and filter changes.

### 6. Less work overall

- **Virtualise** long lists (hundreds of rows or more) with a windowing library, or paginate. This app's lists are server-paged through `usePagedList`; keep page sizes reasonable.
- **Code-split** heavy, rarely used widgets with `lazy()` and `<Suspense>`.
- **TanStack Query** already avoids work: structural sharing keeps unchanged data referentially stable, and tracked results re-render only for fields you read. Don't defeat these (see `tanstack-query.md`).

Source: https://react.dev/reference/react/memo, https://www.developerway.com/posts/react-re-renders-guide, https://react.dev/blog/2025/10/01/react-19-2
