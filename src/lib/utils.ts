import { ApiError } from "./api";

export function getErrorMessage(e: unknown): string {
  if (e instanceof ApiError && e.fieldErrors)
    return "Please fix the highlighted fields.";
  if (e instanceof Error) return e.message;
  return "Something went wrong.";
}

export function isOneOf<T extends string>(
  values: readonly T[],
  value: unknown,
): value is T {
  return values.includes(value as T);
}

export function safeNext(value: string | null): string {
  if (!value?.startsWith("/")) return "/dashboard";
  if (value.startsWith("//") || value.startsWith("/\\")) return "/dashboard";
  return value;
}
