import { HttpResponse, http, type JsonBodyType } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getGetStatusMockHandler,
  getGetStatusResponseMock,
} from "@/lib/api/gen/status/status.msw";
import { server } from "@/test/server";
import { ApiError } from "./error";
import { apiFetch } from "./fetcher";

const { getAccessToken } = vi.hoisted(() => ({
  getAccessToken: vi.fn<() => Promise<string | null>>(),
}));

vi.mock("@/lib/auth/session", () => ({
  session: { getAccessToken },
}));

const URL_PATTERN = "*/api/probe";

function respondWith(body: BodyInit | null, status: number): void {
  server.use(http.get(URL_PATTERN, () => new HttpResponse(body, { status })));
}

function respondWithJson(body: JsonBodyType, status: number): void {
  server.use(http.get(URL_PATTERN, () => HttpResponse.json(body, { status })));
}

async function captureError(): Promise<ApiError> {
  const error = await apiFetch("/api/probe").catch((e: unknown) => e);
  expect(error).toBeInstanceOf(ApiError);
  return error as ApiError;
}

beforeEach(() => {
  getAccessToken.mockResolvedValue(null);
});

afterEach(() => {
  getAccessToken.mockReset();
});

describe("apiFetch", () => {
  describe("requests", () => {
    it("sends the access token as a bearer Authorization header", async () => {
      getAccessToken.mockResolvedValue("token-123");
      let authorization: string | null = null;
      server.use(
        http.get(URL_PATTERN, ({ request }) => {
          authorization = request.headers.get("Authorization");
          return HttpResponse.json({});
        }),
      );

      await apiFetch("/api/probe");

      expect(authorization).toBe("Bearer token-123");
    });

    it("omits the Authorization header when there is no token", async () => {
      let hasAuthorization = true;
      server.use(
        http.get(URL_PATTERN, ({ request }) => {
          hasAuthorization = request.headers.has("Authorization");
          return HttpResponse.json({});
        }),
      );

      await apiFetch("/api/probe");

      expect(hasAuthorization).toBe(false);
    });

    it("keeps caller headers, method and body alongside the token", async () => {
      getAccessToken.mockResolvedValue("token-123");
      let seen: { contentType: string | null; body: unknown } | null = null;
      server.use(
        http.post(URL_PATTERN, async ({ request }) => {
          seen = {
            contentType: request.headers.get("Content-Type"),
            body: await request.json(),
          };
          return HttpResponse.json({ id: "1" }, { status: 201 });
        }),
      );

      const result = await apiFetch<{ id: string }>("/api/probe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Central" }),
      });

      expect(result).toEqual({ id: "1" });
      expect(seen).toEqual({
        contentType: "application/json",
        body: { name: "Central" },
      });
    });
  });

  describe("successful responses", () => {
    it("returns the parsed JSON body from a generated endpoint handler", async () => {
      server.use(
        getGetStatusMockHandler({
          ...getGetStatusResponseMock(),
          status: "ok",
        }),
      );

      const result = await apiFetch<{ status: string }>("/api/status");

      expect(result.status).toBe("ok");
    });

    it("returns undefined for an empty body", async () => {
      respondWith(null, 204);

      await expect(apiFetch("/api/probe")).resolves.toBeUndefined();
    });

    it("returns the raw text when the body is not JSON", async () => {
      respondWith("plain text", 200);

      await expect(apiFetch("/api/probe")).resolves.toBe("plain text");
    });
  });

  describe("error responses", () => {
    it.each([
      [
        "message",
        { message: "From message", detail: "From detail", title: "From title" },
        "From message",
      ],
      ["detail", { detail: "From detail", title: "From title" }, "From detail"],
      ["title", { title: "From title" }, "From title"],
      [
        "the first non-empty field",
        { message: "", detail: "From detail" },
        "From detail",
      ],
      [
        "the first string field",
        { message: 42, title: "From title" },
        "From title",
      ],
    ])("uses %s from the body as the message", async (_, body, message) => {
      respondWithJson(body, 409);

      const error = await captureError();

      expect(error.status).toBe(409);
      expect(error.message).toBe(message);
    });

    it.each([
      [401, "Your session has expired. Please sign in again."],
      [403, "You do not have permission to do that."],
      [404, "That record was not found."],
    ])(
      "falls back to the default message for an empty %i",
      async (status, message) => {
        respondWith(null, status);

        const error = await captureError();

        expect(error.status).toBe(status);
        expect(error.message).toBe(message);
      },
    );

    it("falls back to the status text when there is no default message", async () => {
      server.use(
        http.get(
          URL_PATTERN,
          () =>
            new HttpResponse(null, {
              status: 503,
              statusText: "Service Unavailable",
            }),
        ),
      );

      const error = await captureError();

      expect(error.status).toBe(503);
      expect(error.message).toBe("Service Unavailable");
    });

    it("ignores a non-JSON error body when choosing the message", async () => {
      respondWith("<html>Not found</html>", 404);

      const error = await captureError();

      expect(error.message).toBe("That record was not found.");
    });
  });

  describe("field errors", () => {
    it("camelCases field names and joins multiple messages on a 400", async () => {
      respondWithJson(
        {
          title: "One or more validation errors occurred.",
          errors: {
            FirstName: ["Required.", "Too short."],
            DateOfBirth: ["Must be in the past."],
          },
        },
        400,
      );

      const error = await captureError();

      expect(error.status).toBe(400);
      expect(error.message).toBe("One or more validation errors occurred.");
      expect(error.fieldErrors).toEqual({
        firstName: "Required. Too short.",
        dateOfBirth: "Must be in the past.",
      });
    });

    it("stringifies field errors that are not arrays", async () => {
      respondWithJson({ errors: { Email: "Invalid." } }, 400);

      const error = await captureError();

      expect(error.fieldErrors).toEqual({ email: "Invalid." });
    });

    it("uses the default 400 message and no field errors for an empty 400", async () => {
      respondWith(null, 400);

      const error = await captureError();

      expect(error.message).toBe("Please fix the highlighted fields.");
      expect(error.fieldErrors).toBeUndefined();
    });

    it("does not read field errors from non-400 responses", async () => {
      respondWithJson({ title: "Conflict", errors: { Name: ["Taken."] } }, 409);

      const error = await captureError();

      expect(error.fieldErrors).toBeUndefined();
    });
  });
});
