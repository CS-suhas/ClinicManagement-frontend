# TanStack Query v5 (as used in this app)

The general advice comes from TkDodo's "Practical React Query" series and the TanStack docs. It is translated here to this project's setup:

- Orval generates query hooks, `get*QueryOptions` functions and query keys in `src/lib/api/gen/<tag>/`. Feature `api.ts` files wrap them.
- Mutations declare `meta: { invalidates, success?, error? }`. The global `MutationCache` in `src/lib/query-client.ts` shows the toasts and **returns** the invalidation promise, so a mutation stays pending until the affected queries have refetched.
- Defaults in `makeQueryClient`: `staleTime` 5 minutes, `refetchOnWindowFocus: false`, at most 1 retry, and no retry on 4xx `ApiError`s.

## Server state is not local state

Read `data` from the query wherever it is needed. Never copy it into `useState`.

**Why:** the copy stops receiving refetches and invalidations, so the UI goes stale after a mutation. Syncing it costs an extra render.

**Wrong:**

```tsx
const { data } = usePatientList();
const [patients, setPatients] = useState<Patient[]>([]);
useEffect(() => {
  if (data) setPatients(data.items);
}, [data]);
```

**Right:**

```tsx
const { data } = usePatientList();
const patients = data?.items ?? [];
const active = patients.filter((p) => p.isActive);
```

The one deliberate exception is a form's initial values (see "Forms seeded from a query").

Don't put query data into context either. Call the query hook in each component that needs it; requests are deduplicated and the cache is shared.

Source: https://tkdodo.eu/blog/practical-react-query, https://tkdodo.eu/blog/react-query-and-react-context

## Query keys are dependency arrays

Every input the query function uses must be part of the key. To fetch with new parameters, change the key. Don't call `refetch()` with new parameters, and don't refetch from an effect.

**Why:** a missing input means two different requests share one cache entry: the wrong patient's data is shown for the right ID.

**Wrong:**

```tsx
const { data, refetch } = useQuery({ queryKey: ["appointments"], queryFn: () => search(filter) });
useEffect(() => {
  void refetch();
}, [filter, refetch]);
```

**Right:** in this project, use the Orval-generated options, whose keys include the parameters.

```tsx
const { data } = useQuery(getSearchAppointmentsQueryOptions(filter));
```

- Never hand-write a key for an endpoint Orval already covers.
- A hand-written query (for a combined or derived fetch) gets its key from `resourceKey(resource, ...parts)` so that `meta.invalidates` can find it, and every input goes in `parts`.
- Keys are arrays, ordered from generic to specific.
- Don't share a key between `useQuery` and `useInfiniteQuery`.

Source: https://tkdodo.eu/blog/effective-react-query-keys, https://tkdodo.eu/blog/the-query-options-api

## Share query definitions as options objects

Reuse the generated `get*QueryOptions(...)` in `useQuery`, `useQueries`, `prefetchQuery`, `ensureQueryData` and `getQueryData`. Options objects keep the key and function together and carry the data type, so `queryClient.getQueryData(options.queryKey)` is typed instead of `unknown`.

When customising, spread or pass the `query` options argument Orval generates; don't rebuild the key.

## `select` for transforms and partial subscriptions

Transform in `select` rather than in render or in the query function.

**Why:** `select` runs only when data exists, the cache keeps the raw shape for other consumers, and the component re-renders only when the selected result changes.

An inline `select` is a new function each render, so it re-runs each render. That's fine for cheap work. For expensive transforms, define it at module level, or `useCallback` it if it depends on props.

```tsx
function selectNames(page: PagedResponseOfPatientListItemResponse): string[] {
  return page.items.map((p) => p.name);
}

const { data: names } = useQuery({ ...getSearchPatientsQueryOptions(params), select: selectNames });
```

Source: https://tkdodo.eu/blog/react-query-data-transformations, https://tkdodo.eu/blog/react-query-selectors-supercharged

## Destructure only what you use

Query results track which fields you read and re-render only when those change.

**Wrong:** rest destructuring reads every field, so the component re-renders on every `isFetching` change.

```tsx
const { data, ...rest } = usePatientList();
```

**Right:**

```tsx
const { data, isPending, error } = usePatientList();
```

Same for spreading the whole result into props (`<List {...query} />`).

Source: https://tkdodo.eu/blog/react-query-render-optimizations

## Status checks: data first

Check `data`, then `error`, then the pending state.

**Why:** a failed *background* refetch leaves both stale `data` and an `error`. Checking `error` first replaces a perfectly good list with an error screen.

**Wrong:**

```tsx
if (query.isPending) return <TableSkeleton />;
if (query.isError) return <ErrorCallout message={getErrorMessage(query.error)} />;
return <PatientTable rows={query.data.items} />;
```

**Right:**

```tsx
if (query.data) return <PatientTable rows={query.data.items} />;
if (query.error) return <ErrorCallout message={getErrorMessage(query.error)} />;
return <TableSkeleton />;
```

For disabled or not-yet-enabled queries, `isPending` stays `true` indefinitely. Use `isLoading` (`isPending && isFetching`) to decide whether to show a spinner.

Check what the shared `AsyncContent` component in `src/components/async-content.tsx` does before writing status checks by hand.

Source: https://tkdodo.eu/blog/status-checks-in-react-query, https://tanstack.com/query/v5/docs/framework/react/guides/disabling-queries

## Dependent and lazy queries

Gate a query on missing inputs with `enabled`, or with `skipToken` in a hand-written `queryFn` (no `!` needed):

```tsx
useQuery({
  queryKey: resourceKey("patients", "summary", patientId),
  queryFn: patientId ? () => loadPatientSummary(patientId) : skipToken,
});
```

- A disabled query ignores `invalidateQueries`.
- `refetch()` doesn't work with `skipToken`.
- **Don't** use a permanently disabled query plus `refetch()` on a button. Put the trigger value in state and in the key:

**Wrong:**

```tsx
const query = useQuery({ queryKey: ["search"], queryFn: () => search(term), enabled: false });
return <Button onClick={() => void query.refetch()}>Search</Button>;
```

**Right:**

```tsx
const [submitted, setSubmitted] = useState("");
const query = useQuery({
  queryKey: ["search", submitted],
  queryFn: submitted ? () => search(submitted) : skipToken,
});
```

Dependent queries create request waterfalls. If two requests are always made in sequence, consider whether the backend should offer one endpoint.

Source: https://tanstack.com/query/v5/docs/framework/react/guides/dependent-queries

## `placeholderData` vs `initialData`

- **`placeholderData`:** shown while the real fetch runs, never written to the cache, `isPlaceholderData` is `true`. For pagination and changing filters, use `placeholderData: keepPreviousData` so the old page stays visible while the next loads (the v5 replacement for `keepPreviousData: true`).
- **`initialData`:** real data written to the cache. Use it only to seed a detail query from a list that's already cached, and add `initialDataUpdatedAt` from the list's `dataUpdatedAt`. Otherwise an old list counts as fresh for the full `staleTime`.

Source: https://tkdodo.eu/blog/placeholder-and-initial-data-in-react-query

## Mutations

- **Invalidation goes in `meta.invalidates`.** Add new resources to the `Resource` union and reuse the grouped lists (`APPOINTMENT_CHANGES`, `PROVIDER_CHANGES`). Don't call `invalidateQueries` by hand in components.
- **Prefer `mutate` with callbacks** in ordinary handlers. It handles errors itself; the global cache shows the toast.
- **`mutateAsync` is fine when awaited inside `try`/`catch`.** `FormDialog`'s submit does exactly this to keep the dialog open and map field errors. A bare `void mutation.mutateAsync(...)` or an unawaited call leaves an unhandled rejection.
- **Logic that must always run** (cache writes) belongs in `useMutation`'s options. **UI follow-ups** (navigate, close a panel) belong in the `mutate(vars, { onSuccess })` call; those callbacks don't run if the component has unmounted.
- **Invalidate by default.** Write the response into the cache with `setQueryData` only when it is the complete new entity for a detail query. Patching sorted or filtered lists by hand is error-prone.
- Pass one variables object (`mutate({ id, data })`), as Orval's generated mutations already do.
- Disable submit buttons while `isPending`, and don't fire a second mutation from the same form while the first is in flight.

Source: https://tkdodo.eu/blog/mastering-mutations-in-react-query, https://tkdodo.eu/blog/automatic-query-invalidation-after-mutations

## Optimistic updates

Use them only for small changes that rarely fail (toggles, reordering). Not for actions that close a dialog or navigate away.

**When one place shows the result:** render from the mutation's `variables` while `isPending`. No cache code and no rollback.

```tsx
const toggle = useToggleFavorite();
const shownFavorite = toggle.isPending ? toggle.variables.favorite : patient.favorite;
```

**When many components show the data:** update the cache, with cancel and rollback. In this version (5.108), callbacks get a trailing `context` with the `client`:

```tsx
useMutation({
  mutationFn: toggleFavorite,
  onMutate: async (vars, context) => {
    const key = getGetPatientQueryKey(vars.id);
    await context.client.cancelQueries({ queryKey: key });
    const previous = context.client.getQueryData<Patient>(key);
    context.client.setQueryData<Patient>(key, (old) => (old ? { ...old, favorite: vars.favorite } : old));
    return { previous };
  },
  onError: (_error, vars, result, context) => {
    context.client.setQueryData(getGetPatientQueryKey(vars.id), result?.previous);
  },
  meta: { invalidates: ["patients"] },
});
```

Without `cancelQueries`, an in-flight refetch overwrites the optimistic value. Without the rollback, a failed request leaves the UI lying.

Source: https://tanstack.com/query/v5/docs/framework/react/guides/optimistic-updates, https://tkdodo.eu/blog/concurrent-optimistic-updates-in-react-query

## Forms seeded from a query

Server data is only the form's *initial* value.

- Render the form only once `data` exists, so `useForm({ defaultValues })` gets real values on its first render. `defaultValues` is read once; passing `undefined` first and data later leaves the form empty.
- Key the form by the record ID so switching records remounts it.
- After saving, the mutation's invalidation refreshes the source query; the form closes or resets.

In this project, `FormDialog` takes `entity` and `defaults` and resets when it opens (see `forms.md`).

Source: https://tkdodo.eu/blog/react-query-and-forms

## Errors

- Mutation errors: `meta.error` produces the toast through the global `MutationCache`.
- Query errors: render them inline. If a background refetch fails while data is shown, keep showing the data.
- `throwOnError: (error) => error.status >= 500` sends only some errors to an error boundary. Wrap that boundary in `QueryErrorResetBoundary` so "Try again" actually refetches.
- `useQuery`'s `onSuccess`/`onError`/`onSettled` options were removed in v5. Use `QueryCache({ onError })` for global query error handling.

Source: https://tkdodo.eu/blog/react-query-error-handling

## `useSuspenseQuery`

- `data` is always defined; there's no `enabled` or `placeholderData`.
- It throws to the error boundary only when there's no cached data.
- Wrap key changes in `startTransition`, or the whole boundary flashes its fallback on every filter change.
- Always pair it with an error boundary, `QueryErrorResetBoundary` and `Suspense`.

Source: https://tanstack.com/query/v5/docs/framework/react/guides/suspense

## v5 names to catch in review

| Old | v5 |
|---|---|
| `cacheTime` | `gcTime` |
| `useErrorBoundary` | `throwOnError` |
| `status === "loading"`, `isLoading` as "no data yet" | `status === "pending"`, `isPending`; `isLoading` is now `isPending && isFetching` |
| `keepPreviousData: true` | `placeholderData: keepPreviousData` |
| `onSuccess`/`onError` on `useQuery` | removed; use `QueryCache` callbacks or derive in render |

## Important defaults, and what not to fight

- Control freshness with `staleTime`, not by switching off `refetchOn*` flags per query. This app sets a global 5-minute `staleTime`; override per query only with a reason (for example `staleTime: Infinity` for reference data).
- Structural sharing keeps unchanged parts of the data referentially equal across refetches, so derived `useMemo` values and `memo` children don't recompute needlessly. Don't break it by transforming into new objects in the query function.
- In tests, create a new `QueryClient` per test with `retry: false`.

Source: https://tanstack.com/query/v5/docs/framework/react/guides/important-defaults, https://tkdodo.eu/blog/testing-react-query
