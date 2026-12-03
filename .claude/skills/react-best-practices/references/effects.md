# Effects

An effect synchronises a component with an **external system**: the network (outside TanStack Query), browser APIs, timers, DOM measurement, third-party widgets, global listeners. Most effects found in review are not that, and should be removed.

**Where code belongs:**

- Runs because the component was **displayed**: an effect.
- Runs because the **user did something**: an event handler.
- Can be **computed** from props, state or query data: render.

Source: https://react.dev/learn/you-might-not-need-an-effect, https://react.dev/learn/synchronizing-with-effects

## You might not need an effect: the catalogue

### 1. Derived state

**Wrong:**

```tsx
const [visible, setVisible] = useState<Todo[]>([]);
useEffect(() => {
  setVisible(todos.filter((t) => matches(t, tab)));
}, [todos, tab]);
```

**Right:**

```tsx
const visible = todos.filter((t) => matches(t, tab));
```

Wrap in `useMemo` only if it measures slow.

### 2. Resetting all state when a prop changes

Use `key` on the component (see `state.md`), not an effect that calls every setter.

### 3. Adjusting some state when a prop changes

Store an ID and derive, or adjust during render behind a previous-value guard (see `state.md`).

### 4. Event-specific logic

**Why:** in an effect, it re-runs on mount and remount, for example a "Saved" toast that reappears every time the page is opened.

**Wrong:**

```tsx
useEffect(() => {
  if (appointment.status === "Confirmed") notify.success("Appointment confirmed");
}, [appointment]);
```

**Right:**

```tsx
function handleConfirm(): void {
  confirm.mutate({ id: appointment.id });
}
```

with the toast in the mutation's `meta.success`, or in the `mutate` call's `onSuccess`.

### 5. Requests caused by a user action

Don't create state whose only job is to trigger an effect.

**Wrong:**

```tsx
const [payload, setPayload] = useState<Form | null>(null);
useEffect(() => {
  if (payload) void register(payload);
}, [payload]);
```

**Right:** call the mutation in the submit handler.

```tsx
function handleSubmit(values: Form): void {
  registerPatient.mutate({ data: values });
}
```

Analytics for "page was shown" do belong in an effect, because displaying is the cause.

### 6. Chains of effects

**Why:** each link costs a render. The chain also re-fires if state is ever set back to a previous value.

**Wrong:**

```tsx
useEffect(() => {
  if (card !== null && card.gold) setGoldCount((c) => c + 1);
}, [card]);
useEffect(() => {
  if (goldCount > 3) {
    setRound((r) => r + 1);
    setGoldCount(0);
  }
}, [goldCount]);
```

**Right:** compute all the next state in the handler that caused it, and derive the rest.

```tsx
function handlePlaceCard(next: Card): void {
  setCard(next);
  if (next.gold) {
    if (goldCount < 3) {
      setGoldCount(goldCount + 1);
    } else {
      setGoldCount(0);
      setRound(round + 1);
    }
  }
}
```

A chain is legitimate only when each step synchronises with the network, for example cascading selects that each load options. In this app, express that as dependent queries (see `tanstack-query.md`).

### 7. App initialisation

**Why:** effects run twice in development, and remount in production. App-wide setup isn't tied to a component mounting.

**Wrong:**

```tsx
useEffect(() => {
  loadSettings();
  checkSession();
}, []);
```

**Right:** run it once at module level, or guard with a module-level flag (not a ref).

```tsx
let didInit = false;

function App(): JSX.Element {
  useEffect(() => {
    if (didInit) return;
    didInit = true;
    loadSettings();
    checkSession();
  }, []);
  return <Shell />;
}
```

### 8. Notifying parents of a change

Call the parent's callback in the same handler that sets the state, or make the component controlled (see `state.md`).

### 9. Passing data up to a parent

Data flows down. Don't fetch in a child and call `onLoaded(data)` from an effect. Fetch where the data is needed. In this app, each component that needs server data calls the query hook; TanStack Query deduplicates the request.

### 10. Subscribing to an external store

Use `useSyncExternalStore` (below), not `useState` plus an effect.

### 11. Fetching data

Use TanStack Query. If you ever have to fetch in an effect, handle out-of-order responses.

**Wrong:** typing "hello" can show the results for "hell".

```tsx
useEffect(() => {
  void search(query).then(setResults);
}, [query]);
```

**Right:**

```tsx
useEffect(() => {
  let ignore = false;
  void search(query).then((r) => {
    if (!ignore) setResults(r);
  });
  return () => {
    ignore = true;
  };
}, [query]);
```

An `AbortController` aborted in the cleanup also cancels the request.

### 12. Purchases and other one-shot actions

A mutation in a mount effect re-fires when the user comes back to the page. Put it in the handler.

## Cleanup symmetry

Every setup must have a cleanup that fully undoes it. In development, StrictMode runs setup, cleanup, setup on mount. The target: that sequence looks the same to the user as one setup.

| Setup | Cleanup |
|---|---|
| `addEventListener` | `removeEventListener` with the same function |
| `setInterval` / `setTimeout` | `clearInterval` / `clearTimeout` |
| `subscribe(...)` | the returned unsubscribe |
| connect to a socket or channel | disconnect |
| start an animation | reset to the initial value |
| create a third-party widget | `destroy()` |
| async request | `ignore = true` or `controller.abort()` |

**Wrong:** a ref guard hides the dev symptom but leaks the connection on navigation, and under `<Activity>`.

```tsx
const connected = useRef(false);
useEffect(() => {
  if (connected.current) return;
  connected.current = true;
  createConnection(roomId).connect();
}, [roomId]);
```

**Right:**

```tsx
useEffect(() => {
  const connection = createConnection(roomId);
  connection.connect();
  return () => connection.disconnect();
}, [roomId]);
```

**One effect per concern.** Don't put two independent synchronisations in one effect; changing a dependency of one would restart the other.

Source: https://react.dev/learn/synchronizing-with-effects, https://react.dev/learn/lifecycle-of-reactive-effects

## Honest dependency lists

You don't choose dependencies; the code determines them. Every reactive value the effect reads must be listed: props, state, context, and anything declared in the component body, including functions.

**Why:** a missing dependency means the effect keeps the values from the render where it last ran (a stale closure). It also doesn't re-run when it should.

`[]` means "this effect reads no reactive values". It does not mean "run once".

- **Can be omitted:** `setState` and `dispatch` functions, ref objects (not `ref.current`), module-level constants.
- **Can't work as dependencies:** mutable values such as `ref.current` or `window.location.pathname`. Changing them doesn't cause a render, so the effect won't notice. Use state, or `useSyncExternalStore`.

**Wrong:** `onTick` reads the `count` from the first render forever.

```tsx
useEffect(() => {
  const id = setInterval(() => setCount(count + increment), 1000);
  return () => clearInterval(id);
  // biome-ignore lint/correctness/useExhaustiveDependencies: run once
}, []);
```

**Right:**

```tsx
useEffect(() => {
  const id = setInterval(() => setCount((c) => c + increment), 1000);
  return () => clearInterval(id);
}, [increment]);
```

Source: https://react.dev/learn/removing-effect-dependencies, https://overreacted.io/a-complete-guide-to-useeffect/

## Removing a dependency without suppressing the lint

Treat `useExhaustiveDependencies` as a compile error. If a dependency makes the effect re-run too often, change the code so the dependency isn't needed:

| Symptom | Fix |
|---|---|
| The work is really a response to a user action | Move it to the event handler |
| Changing one value restarts unrelated work | Split into separate effects |
| The effect reads state only to compute the next state | Updater function (`setX((x) => ...)`), or `useReducer` + `dispatch` |
| The effect reads a value that should not trigger a re-run | `useEffectEvent` |
| An object or function dependency is new every render | Move it outside the component, create it inside the effect, or depend on its primitive fields |
| The effect should restart only when an entity changes, not when its other fields change | Depend on the entity's `id`, not the object |

**Object created inside the effect:**

```tsx
useEffect(() => {
  const options = { serverUrl, roomId };
  const connection = createConnection(options);
  connection.connect();
  return () => connection.disconnect();
}, [serverUrl, roomId]);
```

**Object prop, depend on primitives:**

```tsx
function ChatRoom({ options }: { options: ChatOptions }): JSX.Element {
  const { roomId, serverUrl } = options;
  useEffect(() => {
    const connection = createConnection({ roomId, serverUrl });
    connection.connect();
    return () => connection.disconnect();
  }, [roomId, serverUrl]);
  return <Chat />;
}
```

A `biome-ignore lint/correctness/useExhaustiveDependencies` with a reason like "run once" or "only when X opens" is usually one of the rows above. A typical case is "reset a form when a dialog opens": the effect reads `defaultValues` but only wants to re-run on `open`. The fix is either `useEffectEvent` for the reset, or resetting in the handler that opens the dialog, or keying the form content so it remounts each time it opens.

## `useEffectEvent` (stable since React 19.2)

An Effect Event holds logic that reads the latest props and state but must not cause the effect to re-run.

**Wrong:** toggling the theme reconnects the chat.

```tsx
useEffect(() => {
  const connection = createConnection(roomId);
  connection.on("connected", () => showNotification("Connected", theme));
  connection.connect();
  return () => connection.disconnect();
}, [roomId, theme]);
```

**Right:**

```tsx
const onConnected = useEffectEvent(() => {
  showNotification("Connected", theme);
});

useEffect(() => {
  const connection = createConnection(roomId);
  connection.on("connected", () => onConnected());
  connection.connect();
  return () => connection.disconnect();
}, [roomId]);
```

Rules:

- Call Effect Events only from inside effects (or other Effect Events). Not during render, not from event handlers, and never pass them to children or other Hooks.
- Never list them as dependencies. Their identity is deliberately unstable.
- Declare them next to the effect that uses them.
- **Don't use them to dodge a real dependency.** If the effect should re-run when a value changes, it is a dependency. Pass the triggering value as an argument, so async code sees the value that caused the run rather than the latest one.

**Wrong:** URL changes are silently ignored.

```tsx
const logVisit = useEffectEvent(() => log(pageUrl));
useEffect(() => {
  logVisit();
}, []);
```

**Right:**

```tsx
const onVisit = useEffectEvent((url: string) => log(url, cartCount));
useEffect(() => {
  onVisit(pageUrl);
}, [pageUrl]);
```

This replaces the older "latest ref" pattern (store the callback in a ref and update the ref in an effect). Writing the ref during render is not allowed (see `hooks.md`).

Source: https://react.dev/reference/react/useEffectEvent, https://react.dev/learn/separating-events-from-effects

## `useSyncExternalStore`

Use it to read from a mutable source outside React: browser APIs (`navigator.onLine`, `matchMedia`), `localStorage`, a module-level store, a shared timer.

**Why:** it guarantees every component sees the same version of the store during concurrent rendering (no tearing), and it handles subscribe and unsubscribe for you.

```tsx
function subscribe(callback: () => void): () => void {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

export function useOnlineStatus(): boolean {
  return useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
}
```

Pitfalls:

- **`getSnapshot` must return a cached or immutable value.** Returning a new object each call loops forever ("The result of getSnapshot should be cached"). Return a primitive, or the store's own stored reference. `Date.now()` is a new value every call, so a clock store must cache the current tick in a module variable and return that.
- **`subscribe` must be stable.** Declare it at module level, or memoize it on its inputs. Otherwise React resubscribes on every render.
- **Provide `getServerSnapshot`** (third argument) when the page is pre-rendered. It is what the first client render shows, so it must match the server output.
- Don't suspend based on a store value. Store updates can't be transitions, so suspending replaces visible content with a fallback.

Source: https://react.dev/reference/react/useSyncExternalStore

## `useLayoutEffect`

Use `useLayoutEffect` only when you must measure the DOM and update before the browser paints (tooltip positioning, avoiding a visible jump). It blocks painting, so default to `useEffect`. Setting state from a layout measurement is a legitimate reason to set state in an effect.

Source: https://react.dev/reference/react/useLayoutEffect
