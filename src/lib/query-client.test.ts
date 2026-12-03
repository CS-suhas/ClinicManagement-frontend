import {
  MutationObserver,
  type QueryClient,
  type QueryKey,
  QueryObserver,
} from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "./api";
import {
  invalidate,
  type MutationMeta,
  makeQueryClient,
  resourceKey,
} from "./query-client";

const { notify } = vi.hoisted(() => ({
  notify: {
    success: vi.fn<(message: string) => void>(),
    error: vi.fn<(message: string) => void>(),
  },
}));

vi.mock("@/components/notifications", () => ({ notify }));

afterEach(() => {
  notify.success.mockReset();
  notify.error.mockReset();
});

function seed(client: QueryClient, keys: QueryKey[]): void {
  for (const key of keys) client.setQueryData(key, "cached");
}

function invalidatedKeys(client: QueryClient): QueryKey[] {
  return client
    .getQueryCache()
    .getAll()
    .filter((query) => query.state.isInvalidated)
    .map((query) => query.queryKey);
}

async function runMutation(
  client: QueryClient,
  meta: MutationMeta,
  mutationFn: () => Promise<unknown>,
): Promise<unknown> {
  const observer = new MutationObserver(client, { mutationFn, meta });
  return observer.mutate().catch((e: unknown) => e);
}

async function countAttempts(
  client: QueryClient,
  error: Error,
): Promise<number> {
  let attempts = 0;
  await client
    .fetchQuery({
      queryKey: ["retry", error.message],
      queryFn: () => {
        attempts++;
        return Promise.reject(error);
      },
      retryDelay: 0,
    })
    .catch(() => undefined);
  return attempts;
}

describe("resourceKey", () => {
  it("prefixes the parts with the resource name", () => {
    expect(resourceKey("clinics", "c1", "summary")).toEqual([
      "clinics",
      "c1",
      "summary",
    ]);
  });
});

describe("invalidate", () => {
  it("invalidates queries whose key starts with the resource name", async () => {
    const client = makeQueryClient();
    seed(client, [
      ["patients", "p1", "summary"],
      ["clinics", "c1"],
    ]);

    await invalidate(client, ["patients"]);

    expect(invalidatedKeys(client)).toEqual([["patients", "p1", "summary"]]);
  });

  it("invalidates generated keys whose URL path contains the resource", async () => {
    const client = makeQueryClient();
    seed(client, [
      ["/api/patients/p1"],
      ["/api/patients", { Page: 1 }],
      ["/api/clinics/c1"],
    ]);

    await invalidate(client, ["patients"]);

    expect(invalidatedKeys(client)).toEqual([
      ["/api/patients/p1"],
      ["/api/patients", { Page: 1 }],
    ]);
  });

  it.each<[string, QueryKey]>([
    [
      "a path segment that only starts with the name",
      ["/api/patients-archive"],
    ],
    ["a path segment that only contains the name", ["/api/my-patients/1"]],
    ["an object part with the name as a value", [{ resource: "patients" }]],
    ["a nested array part", [["patients"]]],
  ])("does not invalidate %s", async (_, key) => {
    const client = makeQueryClient();
    seed(client, [key]);

    await invalidate(client, ["patients"]);

    expect(invalidatedKeys(client)).toEqual([]);
  });

  it("invalidates queries for each listed resource", async () => {
    const client = makeQueryClient();
    seed(client, [["appointments", "range"], ["/api/providers/x"], ["me"]]);

    await invalidate(client, ["appointments", "providers"]);

    expect(invalidatedKeys(client)).toEqual([
      ["appointments", "range"],
      ["/api/providers/x"],
    ]);
  });

  it("does nothing and returns undefined for an empty list", () => {
    const client = makeQueryClient();
    seed(client, [["patients"]]);

    expect(invalidate(client, [])).toBeUndefined();
    expect(invalidatedKeys(client)).toEqual([]);
  });
});

describe("makeQueryClient mutations", () => {
  it("shows the success message and invalidates the listed resources", async () => {
    const client = makeQueryClient();
    seed(client, [["clinics"], ["patients"]]);

    await runMutation(
      client,
      { success: "Clinic saved", invalidates: ["clinics"] },
      () => Promise.resolve("ok"),
    );

    expect(notify.success).toHaveBeenCalledWith("Clinic saved");
    expect(invalidatedKeys(client)).toEqual([["clinics"]]);
  });

  it("stays quiet and invalidates nothing without meta", async () => {
    const client = makeQueryClient();
    seed(client, [["clinics"]]);

    await runMutation(client, {}, () => Promise.resolve("ok"));

    expect(notify.success).not.toHaveBeenCalled();
    expect(notify.error).not.toHaveBeenCalled();
    expect(invalidatedKeys(client)).toEqual([]);
  });

  it("refetches active affected queries before the mutation settles", async () => {
    const client = makeQueryClient();
    let version = 0;
    const observer = new QueryObserver(client, {
      queryKey: ["patients", "list"],
      queryFn: () =>
        new Promise<number>((resolve) => {
          setTimeout(() => resolve(++version), 20);
        }),
    });
    const unsubscribe = observer.subscribe(() => undefined);
    await observer.refetch();

    await runMutation(client, { invalidates: ["patients"] }, () =>
      Promise.resolve("ok"),
    );

    expect(client.getQueryData(["patients", "list"])).toBe(2);
    unsubscribe();
  });

  it("prefixes the error message with the meta error label", async () => {
    const client = makeQueryClient();

    await runMutation(client, { error: "Could not delete clinic" }, () =>
      Promise.reject(new ApiError(409, "Clinic has providers")),
    );

    expect(notify.error).toHaveBeenCalledWith(
      "Could not delete clinic: Clinic has providers",
    );
  });

  it("uses the field error message for a validation failure", async () => {
    const client = makeQueryClient();

    await runMutation(client, { error: "Could not add patient" }, () =>
      Promise.reject(
        new ApiError(400, "Validation failed", { firstName: "Required." }),
      ),
    );

    expect(notify.error).toHaveBeenCalledWith(
      "Could not add patient: Please fix the highlighted fields.",
    );
  });

  it("does not invalidate or toast on failure without an error label", async () => {
    const client = makeQueryClient();
    seed(client, [["clinics"]]);

    await runMutation(
      client,
      { invalidates: ["clinics"], success: "Saved" },
      () => Promise.reject(new Error("boom")),
    );

    expect(notify.error).not.toHaveBeenCalled();
    expect(notify.success).not.toHaveBeenCalled();
    expect(invalidatedKeys(client)).toEqual([]);
  });
});

describe("makeQueryClient query retries", () => {
  it.each([400, 401, 403, 404, 409])(
    "does not retry an ApiError %i",
    async (status) => {
      const attempts = await countAttempts(
        makeQueryClient(),
        new ApiError(status, `status ${status}`),
      );

      expect(attempts).toBe(1);
    },
  );

  it.each<[string, Error]>([
    ["a server ApiError", new ApiError(503, "unavailable")],
    ["a network error", new TypeError("fetch failed")],
  ])("retries %s exactly once", async (_, error) => {
    const attempts = await countAttempts(makeQueryClient(), error);

    expect(attempts).toBe(2);
  });
});
