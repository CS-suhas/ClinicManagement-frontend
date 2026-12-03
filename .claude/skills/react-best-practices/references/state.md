# State: structure, ownership and identity

## Five structure principles

From react.dev, "Choosing the State Structure":

1. **Group related state** that always changes together (`{ x, y }` rather than two variables).
2. **Avoid contradictions:** don't allow two pieces of state to disagree.
3. **Avoid redundant state:** if it can be computed from props or other state, compute it.
4. **Avoid duplication:** don't hold the same data in two places.
5. **Avoid deep nesting:** keep state flat and normalised.

Source: https://react.dev/learn/choosing-the-state-structure

## Derive, don't sync

If a value can be computed from props, state or query data, compute it during render.

**Why:** a stored copy drifts out of sync. Syncing it with an effect renders once with the stale value, then again with the new one, and adds a state variable that can be set wrongly.

**Wrong:**

```tsx
const [fullName, setFullName] = useState("");
useEffect(() => {
  setFullName(`${first} ${last}`);
}, [first, last]);
```

**Right:**

```tsx
const fullName = `${first} ${last}`;
```

If the computation is measurably slow (about 1 ms or more per interaction in a production build), wrap it in `useMemo`. Measure first.

Source: https://react.dev/learn/you-might-not-need-an-effect, https://kentcdodds.com/blog/dont-sync-state-derive-it

## Store IDs, not copies of objects

**Why:** a copied object goes stale when the source list is edited or refetched.

**Wrong:**

```tsx
const [selected, setSelected] = useState<Patient | null>(null);
```

**Right:**

```tsx
const [selectedId, setSelectedId] = useState<string | null>(null);
const selected = patients.find((p) => p.id === selectedId) ?? null;
```

This also handles deletion: if the selected item disappears from the list, `selected` becomes `null` automatically.

## One status instead of contradictory booleans

**Why:** independent booleans allow impossible combinations, such as `isSending && isSent`.

**Wrong:**

```tsx
const [isSending, setIsSending] = useState(false);
const [isSent, setIsSent] = useState(false);
```

**Right:**

```tsx
type Status = "typing" | "sending" | "sent";
const [status, setStatus] = useState<Status>("typing");
const isSending = status === "sending";
```

For request status, TanStack Query already provides this (`isPending`, `isError`, `data`). Don't duplicate it in local state.

## Don't mirror props in state

`useState(prop)` reads the prop only on the first render. Later changes are ignored.

**Wrong:**

```tsx
function Message({ color }: { color: string }): JSX.Element {
  const [shown] = useState(color);
  return <p style={{ color: shown }}>Hi</p>;
}
```

**Right:** use the prop directly. If you really want an editable copy that starts from the prop, say so in the name (`initialColor`, `defaultColor`) and reset it with `key` when the source identity changes.

```tsx
function Message({ color }: { color: string }): JSX.Element {
  return <p style={{ color }}>Hi</p>;
}
```

Source: https://overreacted.io/writing-resilient-components/

## Adjusting state when a prop changes

In order of preference:

1. **Restructure so nothing needs adjusting:** store an ID and derive (above).
2. **Reset everything with `key`** (next section).
3. **Last resort: adjust during render**, guarded by the previous value. This is still better than an effect, because React re-renders immediately without committing the stale frame.

**Wrong:** renders once with a stale selection, then again.

```tsx
useEffect(() => {
  setSelection(null);
}, [items]);
```

**Acceptable:**

```tsx
const [prevItems, setPrevItems] = useState(items);
if (items !== prevItems) {
  setPrevItems(items);
  setSelection(null);
}
```

Only adjust the *same* component's state this way, and always behind a guard, or it loops.

## State belongs to a position in the tree

React keeps a component's state as long as the same component type renders at the same position. Change the type at that position, or the element that wraps it, and the whole subtree's state is destroyed. Removing a component destroys its state.

```tsx
{isFancy ? <Counter isFancy /> : <Counter isFancy={false} />}
```

State is **kept** across toggles: same type, same position.

```tsx
{isFancy ? (
  <div><Counter /></div>
) : (
  <section><Counter /></section>
)}
```

State is **reset**: the parent element type changes.

This is why defining a component inside another component destroys state on every render (see `components.md`).

Source: https://react.dev/learn/preserving-and-resetting-state

## Reset state deliberately with `key`

**Why:** an effect that clears state when an ID changes renders the stale state first, and is easy to get incomplete (one field forgotten).

**Wrong:** the draft leaks between patients, then gets cleared one render late.

```tsx
function NotesPanel({ patientId }: { patientId: string }): JSX.Element {
  const [draft, setDraft] = useState("");
  useEffect(() => {
    setDraft("");
  }, [patientId]);
  return <TextArea value={draft} onChange={(e) => setDraft(e.target.value)} />;
}
```

**Right:** the parent gives the panel a key, so a new patient means a fresh component.

```tsx
<NotesPanel key={patientId} patientId={patientId} />
```

Common uses: an edit form keyed by the record ID, a detail panel keyed by the selected ID, an error boundary keyed by the route.

To keep state for UI that is hidden (tabs, collapsed panels), either lift the state up, hide with CSS instead of unmounting, or use `<Activity mode="hidden">` (React 19.2), which keeps state and DOM but unmounts effects.

## Where state lives: colocate, lift only when needed

1. Start with state in the component that uses it.
2. Move it *down* into a child if only that child uses it.
3. Lift it to the **closest** common parent only when siblings must coordinate.
4. If passing it down becomes painful, try composition (`children`, slot props) before context.

**Single owner:** each piece of state has exactly one owner. Don't keep two copies in two components and sync them.

**Wrong:** each panel owns `isActive`, and keeping only one open needs extra syncing.

```tsx
function Panel({ title }: { title: string }): JSX.Element {
  const [isActive, setIsActive] = useState(false);
  return <Section title={title} open={isActive} onToggle={() => setIsActive(!isActive)} />;
}
```

**Right:** the parent owns one index.

```tsx
function Accordion(): JSX.Element {
  const [activeIndex, setActiveIndex] = useState(0);
  return (
    <>
      <Panel title="About" isActive={activeIndex === 0} onShow={() => setActiveIndex(0)} />
      <Panel title="Notes" isActive={activeIndex === 1} onShow={() => setActiveIndex(1)} />
    </>
  );
}
```

**The "rendered twice" test** (Dan Abramov): if this component were rendered twice, should an interaction in one copy show in the other? If not, the state is local. Hover, open/closed, and input drafts are local. Server data shown in many places belongs in the query cache, not in a top-level component or context. No component should behave as a singleton.

Source: https://react.dev/learn/sharing-state-between-components, https://kentcdodds.com/blog/state-colocation-will-make-your-react-app-faster, https://overreacted.io/writing-resilient-components/

## Controlled vs uncontrolled

- **Controlled:** the parent drives the value through props (`value` + `onChange`).
- **Uncontrolled:** the component keeps its own state (`defaultValue`), and the parent resets it with `key`.

Choose one per value. Never copy a prop into internal state and sync it with an effect: that is half-controlled, and it ignores later prop changes or overwrites user input.

**Wrong:**

```tsx
function Field({ value }: { value: string }): JSX.Element {
  const [text, setText] = useState(value);
  return <input value={text} onChange={(e) => setText(e.target.value)} />;
}
```

**Right (controlled):**

```tsx
function Field({ value, onChange }: { value: string; onChange: (v: string) => void }): JSX.Element {
  return <input value={value} onChange={(e) => onChange(e.target.value)} />;
}
```

Never switch an input between controlled and uncontrolled. A value that starts `undefined` and later becomes a string triggers React's warning. Use `value={x ?? ""}`. A `value` without `onChange` is read-only; use `readOnly` or `defaultValue`.

In this app, form inputs are owned by react-hook-form; see `forms.md`.

## Notify the parent in the same event

**Wrong:** the parent learns about the change one render late, with two render passes.

```tsx
useEffect(() => {
  onChange(isOn);
}, [isOn, onChange]);
```

**Right:**

```tsx
function update(next: boolean): void {
  setIsOn(next);
  onChange(next);
}
```

Better still, if the parent needs the value, make the component controlled and let the parent own it.

## Reducers

Use `useReducer` when several fields change together or there are many kinds of update.

- Actions describe what happened (`"added"`, `"renamed"`), not which setter to call.
- Reducers are pure. Never mutate `state`; return a new object.
- Throw on unknown action types, so a missing case doesn't silently return `undefined`.
- `dispatch` is stable, so it can be left out of dependency lists. This makes reducers a clean way to remove dependencies from effects.
- Use the lazy initialiser: `useReducer(reducer, arg, init)` rather than `useReducer(reducer, init(arg))`. The same applies to `useState(() => expensive())` rather than `useState(expensive())`, which runs on every render.

**Wrong:**

```tsx
function reducer(state: State, action: Action): State {
  if (action.type === "incremented") {
    state.age++;
    return state;
  }
  return state;
}
```

**Right:**

```tsx
function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "incremented":
      return { ...state, age: state.age + 1 };
    default:
      throw new Error(`Unknown action: ${action.type}`);
  }
}
```

Source: https://react.dev/learn/extracting-state-logic-into-a-reducer, https://react.dev/reference/react/useReducer
