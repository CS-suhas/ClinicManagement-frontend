import { session } from "../auth/session";
import { ApiError } from "./error";

export type ErrorType<_Error> = ApiError;

const DEFAULT_MESSAGES: Record<number, string> = {
  400: "Please fix the highlighted fields.",
  401: "Your session has expired. Please sign in again.",
  403: "You do not have permission to do that.",
  404: "That record was not found.",
};

function baseUrl(): string {
  if (typeof window !== "undefined") return "";
  const internal = process.env.API_INTERNAL_URL || "http://localhost:8080/api";
  return internal.replace(/\/api\/?$/, "");
}

export async function apiFetch<T>(
  url: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  const token = await session.getAccessToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const response = await fetch(`${baseUrl()}${url}`, { ...init, headers });
  const text = await response.text();
  const body = text ? safeJson(text) : undefined;
  if (!response.ok) throw toApiError(response, body);
  return body as T;
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

function toApiError(response: Response, raw: unknown): ApiError {
  const body = (raw && typeof raw === "object" ? raw : {}) as Record<
    string,
    unknown
  >;
  const fieldErrors =
    response.status === 400 ? toFieldErrors(body.errors) : undefined;
  const message =
    [body.message, body.detail, body.title].find(
      (m): m is string => typeof m === "string" && m !== "",
    ) ||
    DEFAULT_MESSAGES[response.status] ||
    response.statusText ||
    "Something went wrong.";
  return new ApiError(response.status, message, fieldErrors);
}

function toFieldErrors(errors: unknown): Record<string, string> | undefined {
  if (!errors || typeof errors !== "object") return undefined;
  return Object.fromEntries(
    Object.entries(errors).map(([key, value]) => [
      key.charAt(0).toLowerCase() + key.slice(1),
      Array.isArray(value) ? value.join(" ") : String(value),
    ]),
  );
}
