# Rendering model and purity

How React decides what to run, and the rules that keep render predictable. Most "weird" bugs (values that lag one render behind, double logs, counters that skip) come from a wrong model of this.

## Trigger, render, commit

- **Trigger:** a render starts on the initial mount, or when state changes in this component or an ancestor. Context changes count as state changes, because context is state held higher up.
- **Render:** React calls your component function, then recursively the components it returns.
- **Commit:** React updates the DOM only where the output differs from last time. After commit it runs ref callbacks, then effects.

Rendering is not a bad thing in itself. It is how React works out whether the DOM needs to change. The only cost is wasted work, which only matters when it's measurably slow (see `performance.md`).

Source: https://react.dev/learn/render-and-commit, https://blog.isquaredsoftware.com/2020/05/blogged-answers-a-mostly-complete-guide-to-react-rendering-behavior/

## What causes a re-render

A component re-renders when:

1. its own state changes (`useState`, `useReducer`);
2. its parent re-renders;
3. a context it reads changes;
4. state inside a custom Hook it calls changes (Hook state is the host component's state).

**Myth: "a component re-renders when its props change."** A component that isn't wrapped in `memo` re-renders because its parent rendered, whether or not its props changed. Props comparison only happens for `memo` components, and it uses `Object.is` per prop. So a new object, array, function or JSX `children` passed every render defeats `memo`.

Source: https://www.joshwcomeau.com/react/why-react-re-renders/, https://www.developerway.com/posts/react-re-renders-guide

## Purity

### Render must not change anything that existed before it ran

**Why:** React may render a component more than once, in any order, or throw a render away without committing it. StrictMode renders twice in development to expose this. Impure renders produce results that differ between runs.

**Wrong:** mutating a module variable during render. Under StrictMode this skips numbers.

```tsx
let guest = 0;

function Cup(): JSX.Element {
  guest = guest + 1;
  return <h2>Guest #{guest}</h2>;
}
```

**Right:** take the value as input.

```tsx
function Cup({ guest }: { guest: number }): JSX.Element {
  return <h2>Guest #{guest}</h2>;
}
```

### Local mutation is fine; mutating inputs is not

Creating an array during render and pushing to it is fine. Pushing to a prop, to state, or to a query result is not.

**Wrong:**

```tsx
function StoryTray({ stories }: { stories: Story[] }): JSX.Element {
  stories.push({ id: "create", label: "Create" });
  return <StoryList stories={stories} />;
}
```

**Right:**

```tsx
function StoryTray({ stories }: { stories: Story[] }): JSX.Element {
  const items = [...stories, { id: "create", label: "Create" }];
  return <StoryList stories={items} />;
}
```

Watch for in-place array methods on props, state or query data: `sort`, `reverse`, `splice`, `push`. Use `toSorted`, `toReversed`, `toSpliced` or copy first.

### No non-deterministic calls in render

`Date.now()`, `new Date()`, `Math.random()`, `crypto.randomUUID()` and `performance.now()` give a different result on every render. Results flicker, memoization breaks, and a random `key` remounts the subtree every time.

**Wrong:**

```tsx
function Row(): JSX.Element {
  const id = crypto.randomUUID();
  return <input id={id} />;
}
```

**Right:** use `useId` for DOM IDs. Generate data IDs when the item is *created* (in the handler), or once with a lazy initialiser: `useState(() => crypto.randomUUID())`. For "current time" in this app, use the shared `useNow` Hook rather than calling `Date.now()` in render.

### Where side effects go

In order of preference:

1. **Event handlers.** They don't have to be pure.
2. **Effects**, as a last resort, to synchronise with an external system (see `effects.md`).

Never call `setState` unconditionally during render (infinite loop), and never read or write `ref.current` during render (see `hooks.md`). State updater functions and reducers must be pure too; StrictMode calls them twice.

Source: https://react.dev/learn/keeping-components-pure, https://react.dev/reference/rules/components-and-hooks-must-be-pure

## State is a snapshot

Within one render, a state variable never changes, even in an async callback created during that render. Setting state only affects the *next* render.

**Wrong:** increments by 1, not 3, because `count` is the same snapshot in all three calls.

```tsx
function handleClick(): void {
  setCount(count + 1);
  setCount(count + 1);
  setCount(count + 1);
}
```

**Right:** queue updater functions when the next state depends on the previous one.

```tsx
function handleClick(): void {
  setCount((c) => c + 1);
  setCount((c) => c + 1);
  setCount((c) => c + 1);
}
```

Consequences:

- Reading state right after setting it gives the old value. Compute the new value into a local variable and use that.
- A `setTimeout` or promise callback sees the values from the render that created it (a stale closure). Use an updater function, or read the latest value another way (see `effects.md`, `useEffectEvent`).

Source: https://react.dev/learn/state-as-a-snapshot

## Batching

All updates queued in the same tick are batched into one render, including updates after `await`, inside `setTimeout` and inside promise callbacks. Updates are applied in queue order: `setN((n) => n + 1)`, then `setN(42)`, then `setN((n) => n + 1)` gives 43.

Use `flushSync` only when you must have the DOM updated synchronously, for example to scroll to a just-added item.

Source: https://react.dev/learn/queueing-a-series-of-state-updates

## Same-value bailout and immutability

Setting state to a value that is `Object.is`-equal to the current one bails out: children don't re-render. This is why you must update immutably.

**Wrong:** the object is the same reference, so React may skip the render, and any memo or effect comparing it sees no change.

```tsx
function handleRename(name: string): void {
  person.name = name;
  setPerson(person);
}
```

**Right:**

```tsx
function handleRename(name: string): void {
  setPerson((p) => ({ ...p, name }));
}
```

## Lifecycle of a function component

- **Mount:** first render, then commit, then ref callbacks and effect setups run.
- **Update:** re-render, then commit. Effects whose dependencies changed run their *previous* cleanup, then their new setup.
- **Unmount:** all cleanups run, and all state in that subtree is destroyed.

Don't map effects onto class lifecycles (`componentDidMount`). Think of each effect as "start synchronising" and "stop synchronising", which may happen many times while the component stays mounted. Each render has its own props, state, event handlers and effects (closures); a cleanup sees the props of the render that created it.

Since React 19.2, a hidden `<Activity>` boundary also runs effect cleanups while keeping state, so effects that don't clean up properly cause production bugs, not only dev warnings.

Source: https://react.dev/learn/lifecycle-of-reactive-effects, https://overreacted.io/a-complete-guide-to-useeffect/, https://react.dev/blog/2025/10/01/react-19-2

## StrictMode

StrictMode is development-only and does four things:

1. **Renders twice:** component bodies, `useState`/`useMemo`/`useReducer` initialisers, and updater functions run twice. This exposes impure render. (Since React 19, the second render reuses `useMemo`/`useCallback` results from the first.)
2. **Runs an extra effect setup, cleanup, setup cycle on mount.** This exposes missing cleanups.
3. **Runs an extra ref-callback setup, cleanup, setup cycle** (React 19). This exposes missing ref cleanups.
4. **Warns about deprecated APIs.**

Rules:

- Never "fix" a double fetch or double log by removing StrictMode or adding a `useRef` "has run" guard. The guard hides the dev symptom and leaves the real bug: the effect doesn't clean up, so it leaks on navigation and under `<Activity>`. Fix the cleanup or make the operation idempotent.
- Analytics firing twice in development is acceptable. Don't contort code to avoid it.

Source: https://react.dev/reference/react/StrictMode, https://react.dev/blog/2024/04/25/react-19-upgrade-guide
