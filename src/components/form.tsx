"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  Button,
  Dialog,
  Flex,
  Select,
  TextArea,
  TextField,
} from "@radix-ui/themes";
import {
  type ComponentProps,
  type JSX,
  type ReactNode,
  type Ref,
  useEffect,
  useId,
} from "react";
import {
  Controller,
  type DefaultValues,
  type FieldValues,
  FormProvider,
  type Path,
  type UseFormReturn,
  useForm,
  useFormContext,
} from "react-hook-form";
import type { z } from "zod";
import { ApiError } from "@/lib/api";
import { getErrorMessage } from "@/lib/utils";
import { ErrorCallout } from "./error-callout";
import { FormField } from "./form-field";
import { SearchField } from "./search-field";

export function fillDefaults<T extends object>(
  defaults: T,
  entity?: Partial<Record<keyof T, unknown>> | null,
): T {
  if (!entity) return defaults;
  const values = { ...defaults } as Record<string, unknown>;
  for (const key of Object.keys(defaults))
    values[key] = entity[key as keyof T] ?? values[key];
  return values as T;
}

export function FormDialog<
  TSchema extends z.ZodType<FieldValues, FieldValues>,
>({
  open,
  onOpenChange,
  noun,
  entity,
  defaults,
  title = entity ? `Edit ${noun}` : `New ${noun}`,
  description = "Fill in the details below.",
  submitLabel = entity ? "Save changes" : `Create ${noun}`,
  schema,
  onSubmit,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  noun: string;
  entity?: Partial<Record<keyof z.input<TSchema>, unknown>> | null;
  defaults: z.input<TSchema>;
  title?: string;
  description?: string;
  submitLabel?: string;
  schema: TSchema;
  onSubmit: (values: z.output<TSchema>) => unknown;
  children:
    | ReactNode
    | ((
        form: UseFormReturn<z.input<TSchema>, unknown, z.output<TSchema>>,
      ) => ReactNode);
}): JSX.Element {
  const defaultValues = fillDefaults(defaults, entity) as DefaultValues<
    z.input<TSchema>
  >;
  const form = useForm<z.input<TSchema>, unknown, z.output<TSchema>>({
    resolver: zodResolver(schema),
    defaultValues,
  });

  // biome-ignore lint/correctness/useExhaustiveDependencies: reset only when the dialog opens.
  useEffect(() => {
    if (open) form.reset(defaultValues);
  }, [open]);

  const submit = form.handleSubmit(async (values) => {
    try {
      await onSubmit(values);
      onOpenChange(false);
    } catch (e) {
      setFormErrors(form, e);
    }
  });

  const { isSubmitting, errors } = form.formState;

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Content maxWidth="520px">
        <Dialog.Title>{title}</Dialog.Title>
        <Dialog.Description size="2" color="gray" mb="4">
          {description}
        </Dialog.Description>
        <FormProvider {...form}>
          <form onSubmit={submit} noValidate>
            <Flex direction="column" gap="3">
              {errors.root?.message && (
                <ErrorCallout message={errors.root.message} />
              )}
              {typeof children === "function" ? children(form) : children}
            </Flex>
            <Flex gap="3" mt="5" justify="end">
              <Dialog.Close>
                <Button
                  type="button"
                  variant="soft"
                  color="gray"
                  disabled={isSubmitting}
                >
                  Cancel
                </Button>
              </Dialog.Close>
              <Button type="submit" loading={isSubmitting}>
                {submitLabel}
              </Button>
            </Flex>
          </form>
        </FormProvider>
      </Dialog.Content>
    </Dialog.Root>
  );
}

export function setFormErrors<T extends FieldValues>(
  form: UseFormReturn<T, unknown, unknown>,
  error: unknown,
): void {
  if (error instanceof ApiError && error.fieldErrors) {
    for (const [name, message] of Object.entries(error.fieldErrors))
      form.setError(name as Path<T>, { message });
    return;
  }
  form.setError("root", { message: getErrorMessage(error) });
}

function useFieldError(name: string): string | undefined {
  const { formState, getFieldState } = useFormContext();
  return getFieldState(name, formState).error?.message;
}

export function TextInput({
  name,
  label,
  slot,
  ...inputProps
}: Omit<ComponentProps<typeof TextField.Root>, "name" | "children"> & {
  name: string;
  label: string;
  slot?: string;
}): JSX.Element {
  const generatedId = useId();
  const id = inputProps.id ?? generatedId;
  const { register } = useFormContext();
  return (
    <FormField label={label} htmlFor={id} error={useFieldError(name)}>
      <TextField.Root {...inputProps} id={id} {...register(name)}>
        {slot && <TextField.Slot>{slot}</TextField.Slot>}
      </TextField.Root>
    </FormField>
  );
}

export function NumberInput({
  name,
  label,
  min,
  step,
}: {
  name: string;
  label: string;
  min?: number;
  step?: number;
}): JSX.Element {
  const id = useId();
  return (
    <FormField label={label} htmlFor={id} error={useFieldError(name)}>
      <Controller
        name={name}
        render={({ field }): JSX.Element => (
          <TextField.Root
            id={id}
            type="number"
            min={min}
            step={step}
            ref={field.ref}
            value={field.value ?? ""}
            onBlur={field.onBlur}
            onChange={(e): void =>
              field.onChange(
                e.target.value === "" ? null : Number(e.target.value),
              )
            }
          />
        )}
      />
    </FormField>
  );
}

export function TextAreaInput({
  name,
  label,
}: {
  name: string;
  label: string;
}): JSX.Element {
  const id = useId();
  const { register } = useFormContext();
  return (
    <FormField label={label} htmlFor={id} error={useFieldError(name)}>
      <TextArea id={id} {...register(name)} />
    </FormField>
  );
}

export type Option = { value: string; label: string };

export function optionsFrom(labels: Record<string, string>): Option[] {
  return Object.entries(labels).map(([value, label]) => ({ value, label }));
}

const NONE = "__none__";

function OptionSelect({
  id,
  ref,
  value,
  onChange,
  onBlur,
  options,
  placeholder,
  noneLabel,
  disabled,
}: {
  id: string;
  ref?: Ref<HTMLButtonElement>;
  value: string | null | undefined;
  onChange: (value: string | null) => void;
  onBlur?: () => void;
  options: Option[];
  placeholder?: string;
  noneLabel?: string;
  disabled?: boolean;
}): JSX.Element {
  return (
    <Select.Root
      value={value ?? (noneLabel ? NONE : undefined)}
      disabled={disabled}
      onValueChange={(v): void => onChange(v === NONE ? null : v)}
    >
      <Select.Trigger
        id={id}
        ref={ref}
        onBlur={onBlur}
        placeholder={placeholder}
        style={{ width: "100%" }}
      />
      <Select.Content>
        {noneLabel && <Select.Item value={NONE}>{noneLabel}</Select.Item>}
        {options.map((o) => (
          <Select.Item key={o.value} value={o.value}>
            {o.label}
          </Select.Item>
        ))}
      </Select.Content>
    </Select.Root>
  );
}

export function SelectInput({
  name,
  label,
  options,
  placeholder,
  noneLabel,
  disabled,
}: {
  name: string;
  label: string;
  options: Option[];
  placeholder?: string;
  noneLabel?: string;
  disabled?: boolean;
}): JSX.Element {
  const id = useId();
  return (
    <FormField label={label} htmlFor={id} error={useFieldError(name)}>
      <Controller
        name={name}
        render={({ field }): JSX.Element => (
          <OptionSelect
            id={id}
            ref={field.ref}
            value={field.value}
            onChange={field.onChange}
            onBlur={field.onBlur}
            options={options}
            placeholder={placeholder}
            noneLabel={noneLabel}
            disabled={disabled}
          />
        )}
      />
    </FormField>
  );
}

export function SearchSelectInput({
  name,
  label,
  options,
  query,
  onQueryChange,
  searchPlaceholder,
  placeholder,
  disabled,
}: {
  name: string;
  label: string;
  options: Option[];
  query: string;
  onQueryChange: (query: string) => void;
  searchPlaceholder: string;
  placeholder?: string;
  disabled?: boolean;
}): JSX.Element {
  const id = useId();
  return (
    <FormField label={label} htmlFor={id} error={useFieldError(name)}>
      <SearchField
        value={query}
        onChange={onQueryChange}
        placeholder={searchPlaceholder}
      />
      <Controller
        name={name}
        render={({ field }): JSX.Element => (
          <OptionSelect
            id={id}
            ref={field.ref}
            value={field.value}
            onChange={field.onChange}
            onBlur={field.onBlur}
            options={options}
            placeholder={placeholder}
            disabled={disabled}
          />
        )}
      />
    </FormField>
  );
}
