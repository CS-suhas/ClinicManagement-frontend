import { HttpResponse, http } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api";
import {
  getGetCurrentUserMockHandler,
  getGetCurrentUserResponseMock,
} from "@/lib/api/gen/me/me.msw";
import { server } from "@/test/server";
import { getCurrentUser } from "./api";

const { session } = vi.hoisted(() => ({
  session: {
    hasSession: vi.fn<() => Promise<boolean>>(),
    clear: vi.fn<() => Promise<void>>(),
    getAccessToken: vi.fn<() => Promise<string | null>>(),
  },
}));

vi.mock("@/lib/auth/session", () => ({ session }));

beforeEach(() => {
  session.hasSession.mockResolvedValue(true);
  session.clear.mockResolvedValue(undefined);
  session.getAccessToken.mockResolvedValue("token");
});

afterEach(() => {
  session.hasSession.mockReset();
  session.clear.mockReset();
  session.getAccessToken.mockReset();
});

function serveMeError(status: number): void {
  server.use(
    http.get("*/api/me", () =>
      HttpResponse.json({ title: `status ${status}` }, { status }),
    ),
  );
}

describe("getCurrentUser", () => {
  it("returns null without a request when there is no session", async () => {
    session.hasSession.mockResolvedValue(false);
    let requested = false;
    server.use(
      getGetCurrentUserMockHandler(() => {
        requested = true;
        return getGetCurrentUserResponseMock();
      }),
    );

    await expect(getCurrentUser()).resolves.toBeNull();
    expect(requested).toBe(false);
  });

  it("keeps only the roles the app knows about", async () => {
    server.use(
      getGetCurrentUserMockHandler({
        ...getGetCurrentUserResponseMock(),
        roles: ["doctor", "offline_access", "admin", "uma_authorization"],
      }),
    );

    const user = await getCurrentUser();

    expect(user?.roles).toEqual(["doctor", "admin"]);
  });

  it("keeps the profile fields from the API", async () => {
    server.use(
      getGetCurrentUserMockHandler({
        ...getGetCurrentUserResponseMock(),
        subject: "sub-1",
        displayName: "Dr Ann",
        clinicAdminOf: ["clinic-1"],
      }),
    );

    const user = await getCurrentUser();

    expect(user).toMatchObject({
      subject: "sub-1",
      displayName: "Dr Ann",
      clinicAdminOf: ["clinic-1"],
    });
  });

  it("falls back to the subject for a missing display name", async () => {
    server.use(
      getGetCurrentUserMockHandler({
        ...getGetCurrentUserResponseMock(),
        subject: "sub-1",
        displayName: null,
      }),
    );

    const user = await getCurrentUser();

    expect(user?.displayName).toBe("sub-1");
  });

  it("uses empty defaults for a missing subject and clinic list", async () => {
    server.use(
      http.get("*/api/me", () =>
        HttpResponse.json({
          subject: null,
          roles: [],
          patient: null,
          provider: null,
          displayName: null,
        }),
      ),
    );

    const user = await getCurrentUser();

    expect(user).toMatchObject({
      subject: "",
      displayName: "",
      clinicAdminOf: [],
    });
  });

  it("clears the session and returns null on a 401", async () => {
    serveMeError(401);

    await expect(getCurrentUser()).resolves.toBeNull();
    expect(session.clear).toHaveBeenCalledOnce();
  });

  it.each([403, 500])(
    "rethrows a %i without clearing the session",
    async (status) => {
      serveMeError(status);

      const error = await getCurrentUser().catch((e: unknown) => e);

      expect(error).toBeInstanceOf(ApiError);
      expect((error as ApiError).status).toBe(status);
      expect(session.clear).not.toHaveBeenCalled();
    },
  );
});
