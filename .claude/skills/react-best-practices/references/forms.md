# Forms: react-hook-form 7 + zod 4 + Radix Themes

Project setup: `FormDialog` in `src/components/form.tsx` owns `useForm` with `zodResolver(schema)`, typed `useForm<z.input<S>, unknown, z.output<S>>`, and wraps children in `FormProvider`. The inputs in the same file (`TextInput`, `NumberInput`, `TextAreaInput`, selects) read the form from context. `setFormErrors` maps server `fieldErrors` onto fields, or onto `root`.

## `defaultValues`: complete, never `undefined`, read once

- Give every field a default: `""` for text, `null` for an empty number or select, `[]` for arrays.
- `defaultValues` is cached on the first render. To change it later, use `reset(values)` or the `values` option.
- `isDirty` compares against `defaultValues`. A field with no default goes from `undefined` to `""` and counts as dirty forever.
- An `undefined` default for a controlled input causes React's "uncontrolled to controlled" warning.

**Wrong:**

```tsx
useForm({ defaultValues: { name: undefined } });
```

**Right:**

```tsx
useForm({ defaultValues: { name: "", age: null, tags: [] } });
```

In this project, schemas come with a `defaults` object and `fillDefaults(defaults, entity)` merges an existing record over it. Keep `defaults` complete.

Source: https://react-hook-form.com/docs/useform, https://react-hook-form.com/docs/useform/formstate

## Loading values from the server

Options, in order of preference:

1. **Render the form after the data exists**, and key it by record ID. `defaultValues` then has real values on the first render.
2. **`values` option** for data that may update while the form is open. `values` is deep-compared and resets the form when it changes, which overwrites user edits unless you add `resetOptions: { keepDirtyValues: true }`.
3. **`reset(data)`** when an event loads new data (for example, a dialog opening).

**Wrong:** `defaultValues` is read on the first render, while `data` is still `undefined`.

```tsx
const { data } = useGetPatient(id);
const form = useForm({ defaultValues: data });
```

**Wrong:** a background refetch wipes what the user typed.

```tsx
useForm({ values: query.data });
```

**Right:**

```tsx
useForm({ values: query.data, resetOptions: { keepDirtyValues: true } });
```

Async `defaultValues: async () => ...` runs once on mount. If it rejects, `formState.isLoading` stays `true` forever. With TanStack Query available, prefer option 1 so the query cache stays the single source of truth.

## Reset patterns

- `reset(values)` makes `values` the new defaults, so `isDirty` becomes false against them. Pass `{ keepDefaultValues: true }` to keep the original baseline.
- Always pass complete values to `reset`, or `Controller` fields aren't restored.
- After a successful submit, either reset in the mutation's `onSuccess` or in an effect watching `formState.isSubmitSuccessful`. Don't call `reset` synchronously inside the submit handler before the submission has settled.

**Dialogs:** a dialog whose content stays mounted while closed keeps the last form state. Either reset when it opens (what `FormDialog` does) or unmount the content when closed and key it by entity. Resetting from an effect on `open` reads `defaultValues` without listing it, which is why `FormDialog` carries a `biome-ignore`. A suppression-free alternative is to wrap the reset in `useEffectEvent`, or to reset in the handler that opens the dialog.

Source: https://react-hook-form.com/docs/useform/reset

## `register` vs `Controller`

- **`register`** for anything that renders a native `<input>`/`<textarea>` and works with `name`, `onChange(event)`, `onBlur` and `ref`. Radix Themes `TextField.Root` and `TextArea` do.
- **`Controller` / `useController`** for components that report values rather than events, or have no native input: Radix `Select.Root`, `Checkbox`, `Switch`, `RadioGroup`, `Slider`, `SegmentedControl`. Also for inputs that need value conversion (empty number input to `null`, not `NaN`).
- **Pass `field.ref`** to the focusable element (for example the `Select.Trigger` or the text field). React Hook Form uses it to focus the first invalid field on submit. Without it, validation errors don't move focus.
- Pass `field.onBlur` so `onBlur`/`onTouched` validation modes work.
- Never both `register` and `Controller` the same field, and don't mirror a controlled field's value into local state.

**Wrong:** Radix `Select` has no `onChange(event)`.

```tsx
<Select.Root {...register("role")} />
```

**Right:**

```tsx
<Controller
  name="role"
  control={control}
  render={({ field }): JSX.Element => (
    <Select.Root value={field.value} onValueChange={field.onChange}>
      <Select.Trigger ref={field.ref} onBlur={field.onBlur} />
      <Select.Content>{options}</Select.Content>
    </Select.Root>
  )}
/>
```

Source: https://react-hook-form.com/docs/usecontroller/controller

## Watching values: `useWatch` and `subscribe`, not `watch()`

- `form.watch("field")` during render subscribes the **whole form host** to that field: the component that called `useForm` (here, the whole dialog) re-renders on every keystroke.
- `watch` returns values through interior mutability, so its result goes stale inside `useMemo`/`useCallback`, and the React Compiler can't memoize around it (eslint-plugin-react-hooks flags it as `incompatible-library`).
- **`useWatch({ control, name })`** re-renders only the component that calls it. Put it in the small child that needs the value. Always pass `name`.
- **`useWatch({ control, compute })`** derives a value from the form and re-renders only when the derived value changes (available in the installed 7.92).
- **`form.subscribe({ formState: { values: true }, callback })`**, or `watch(callback)`, for side effects without re-rendering. Return the unsubscribe from the effect cleanup.
- Values set before `useWatch` subscribes are missed; on the first render it returns the default value.

**Wrong:**

```tsx
const clinicId = form.watch("clinicId");
const total = useMemo(() => price * form.watch("quantity"), [form, price]);
```

**Right:**

```tsx
function Total({ control, price }: { control: Control<OrderInput>; price: number }): JSX.Element {
  const quantity = useWatch({ control, name: "quantity" });
  return <Text>{quantity * price}</Text>;
}
```

Source: https://react-hook-form.com/docs/usewatch, https://react-hook-form.com/docs/useform/subscribe, https://react.dev/reference/eslint-plugin-react-hooks/lints/incompatible-library

## `formState` is a subscription proxy

- Read the `formState` fields you need **during render, unconditionally**. Reading a field only inside a handler, an effect, or after a short-circuit (`isBusy || formState.isValid`) may never subscribe to it, so the value doesn't update.
- Destructure at the top: `const { isSubmitting, errors } = form.formState;` (as `FormDialog` does).
- In effects, depend on `formState` (the proxy), not on `formState.errors`.
- Move submit-button state into a child that calls `useFormState({ control })` if re-rendering the whole form is a problem.
- `isSubmitting` is accurate only if the submit handler returns or awaits the promise.
- With `mode: "onSubmit"` (the default) or `"onBlur"`, `isValid` can be `false` while `errors` is empty. `mode: "onChange"` validates on every keystroke and costs noticeably more.

**Wrong:** `isValid` is never subscribed.

```tsx
return <Button disabled={isBusy || !form.formState.isValid}>Save</Button>;
```

**Right:**

```tsx
const { isValid, isSubmitting } = form.formState;
return <Button disabled={isBusy || !isValid || isSubmitting}>Save</Button>;
```

Source: https://react-hook-form.com/docs/useform/formstate

## zod 4 typing: input vs output

- Don't write `useForm<z.infer<typeof schema>>()`. `z.infer` is the **output** type, and a single type argument pins input and output together. That breaks with `.default()`, `.transform()` and `z.coerce`.
- Either let `zodResolver` infer (no type arguments), or pass all three: `useForm<z.input<S>, unknown, z.output<S>>` (what `FormDialog` does). `handleSubmit` then receives the parsed output.
- In zod 4, `z.coerce.number()` has input type `unknown`. Narrow it with `z.coerce.number<string>()`, or model empty inputs explicitly (`z.number().nullable()` plus a `null`-producing input, as `NumberInput` does).
- With a `resolver`, react-hook-form's built-in `rules`/`validate` are ignored. Put all validation in the schema.
- Field errors are nested objects. Use `getFieldState(name, formState)` or `errors.field?.message`, not flat dotted keys.
- Shared validation helpers live in `src/lib/validation.ts`; reuse them.

**Wrong:**

```tsx
const schema = z.object({ age: z.coerce.number().int().min(0) });
useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) });
```

**Right:**

```tsx
const schema = z.object({ age: z.coerce.number<string>().int().min(0) });
type FormInput = z.input<typeof schema>;
type FormOutput = z.output<typeof schema>;
const form = useForm<FormInput, unknown, FormOutput>({
  resolver: zodResolver(schema),
  defaultValues: { age: "" },
});
```

Source: https://zod.dev/v4/changelog, https://github.com/react-hook-form/resolvers

## Submitting

- Submit through `handleSubmit`. Await the mutation (`mutateAsync`) inside `try`/`catch` so `isSubmitting` is accurate and server errors map onto fields with `setFormErrors`. That is `FormDialog`'s pattern; don't duplicate it per form.
- Disable or mark loading the submit button while submitting. Radix `Button` has a `loading` prop.
- Don't close the dialog or navigate until the mutation has succeeded.
