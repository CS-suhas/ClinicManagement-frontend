// @vitest-environment jsdom
import { act, waitFor } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { describe, expect, it, vi } from "vitest";
import type { ProviderResponse } from "@/lib/api";
import {
  getGetClinicSummaryMockHandler,
  getGetClinicSummaryResponseMock,
} from "@/lib/api/gen/clinics/clinics.msw";
import {
  getSearchProviderDirectoryMockHandler,
  getSearchProvidersMockHandler,
} from "@/lib/api/gen/providers/providers.msw";
import { buildProvider, paged, pageParam } from "@/test/fixtures";
import { buildUser, renderHookWithProviders } from "@/test/render";
import { server } from "@/test/server";
import {
  useClinicDoctorPreview,
  useClinicSummary,
  useDeleteClinic,
} from "./api";

vi.mock("@/lib/auth/session", () => ({
  session: { getAccessToken: (): Promise<null> => Promise.resolve(null) },
}));

function trackClinicDeletes(): string[] {
  const deleted: string[] = [];
  server.use(
    http.delete("*/api/clinics/:id", ({ params }) => {
      deleted.push(String(params.id));
      return new HttpResponse(null, { status: 204 });
    }),
  );
  return deleted;
}

function providers(
  count: number,
  clinicId: string,
  from = 0,
): ProviderResponse[] {
  return Array.from({ length: count }, (_, i) =>
    buildProvider({
      id: `${clinicId}-doc-${from + i}`,
      clinicId,
      firstName: `First${from + i}`,
    }),
  );
}

describe("useDeleteClinic", () => {
  it("refuses to delete a clinic that still has providers", async () => {
    const deleted = trackClinicDeletes();
    let clinicFilter: string | null = null;
    server.use(
      getSearchProvidersMockHandler(({ request }) => {
        clinicFilter = new URL(request.url).searchParams.get("clinicId");
        return paged([buildProvider()], 3);
      }),
    );
    const { result } = renderHookWithProviders(() => useDeleteClinic());

    await expect(
      act(() => result.current.mutateAsync("clinic-1")),
    ).rejects.toThrow(
      "Cannot delete: 3 provider(s) still belong to this clinic.",
    );

    expect(deleted).toEqual([]);
    expect(clinicFilter).toBe("clinic-1");
  });

  it("deletes a clinic with no providers", async () => {
    const deleted = trackClinicDeletes();
    server.use(getSearchProvidersMockHandler(paged([], 0)));
    const { result } = renderHookWithProviders(() => useDeleteClinic());

    await act(() => result.current.mutateAsync("clinic-1"));

    expect(deleted).toEqual(["clinic-1"]);
  });
});

describe("useClinicDoctorPreview", () => {
  it("counts doctors per clinic and keeps at most eight in the preview", async () => {
    server.use(
      getSearchProviderDirectoryMockHandler(
        paged([...providers(10, "clinic-a"), ...providers(2, "clinic-b")]),
      ),
    );
    const { result } = renderHookWithProviders(() => useClinicDoctorPreview());

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    const previews = result.current.data ?? {};
    expect(Object.keys(previews)).toEqual(["clinic-a", "clinic-b"]);
    expect(previews["clinic-a"]?.count).toBe(10);
    expect(previews["clinic-a"]?.doctors).toHaveLength(8);
    expect(previews["clinic-b"]?.count).toBe(2);
    expect(previews["clinic-b"]?.doctors[0]).toEqual({
      id: "clinic-b-doc-0",
      firstName: "First0",
      lastName: "Perera",
      specialty: "Cardiology",
    });
  });

  it("fetches further pages until it reaches the total", async () => {
    const pages: number[] = [];
    server.use(
      getSearchProviderDirectoryMockHandler(({ request }) => {
        const page = pageParam(request);
        pages.push(page);
        return page === 1
          ? paged(providers(100, "clinic-a"), 130)
          : paged(providers(30, "clinic-a", 100), 130, 2);
      }),
    );
    const { result } = renderHookWithProviders(() => useClinicDoctorPreview());

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(pages).toEqual([1, 2]);
    expect(result.current.data?.["clinic-a"]?.count).toBe(130);
  });

  it("stops at an empty page even if the total says there are more", async () => {
    const pages: number[] = [];
    server.use(
      getSearchProviderDirectoryMockHandler(({ request }) => {
        const page = pageParam(request);
        pages.push(page);
        return page === 1 ? paged(providers(2, "clinic-a"), 50) : paged([], 50);
      }),
    );
    const { result } = renderHookWithProviders(() => useClinicDoctorPreview());

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(pages).toEqual([1, 2]);
    expect(result.current.data?.["clinic-a"]?.count).toBe(2);
  });

  it("stops after five pages", async () => {
    const pages: number[] = [];
    server.use(
      getSearchProviderDirectoryMockHandler(({ request }) => {
        const page = pageParam(request);
        pages.push(page);
        return paged(providers(100, "clinic-a", page * 100), 10_000, page);
      }),
    );
    const { result } = renderHookWithProviders(() => useClinicDoctorPreview());

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(pages).toEqual([1, 2, 3, 4, 5]);
    expect(result.current.data?.["clinic-a"]?.count).toBe(500);
  });
});

describe("useClinicSummary", () => {
  function serveSummary(todayAppointmentCount: number): void {
    server.use(
      getGetClinicSummaryMockHandler({
        ...getGetClinicSummaryResponseMock(),
        todayAppointmentCount,
        providers: providers(7, "clinic-1"),
      }),
    );
  }

  it.each([
    ["an admin", buildUser({ roles: ["admin"] })],
    [
      "an admin of this clinic",
      buildUser({ roles: ["clinicadmin"], clinicAdminOf: ["clinic-1"] }),
    ],
  ])("shows today's appointment count to %s", async (_, user) => {
    serveSummary(12);
    const { result } = renderHookWithProviders(
      () => useClinicSummary("clinic-1"),
      { user },
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data?.todayAppointmentCount).toBe(12);
  });

  it.each([
    ["a patient", buildUser({ roles: ["patient"] })],
    [
      "an admin of another clinic",
      buildUser({ roles: ["clinicadmin"], clinicAdminOf: ["clinic-2"] }),
    ],
  ])("hides today's appointment count from %s", async (_, user) => {
    serveSummary(12);
    const { result } = renderHookWithProviders(
      () => useClinicSummary("clinic-1"),
      { user },
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data?.todayAppointmentCount).toBeNull();
  });

  it("keeps the top five providers as doctor refs", async () => {
    serveSummary(0);
    const { result } = renderHookWithProviders(
      () => useClinicSummary("clinic-1"),
      { user: buildUser({ roles: ["patient"] }) },
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data?.providers.map((p) => p.id)).toEqual(
      providers(5, "clinic-1").map((p) => p.id),
    );
    expect(result.current.data?.providers[0]).not.toHaveProperty("fee");
  });

  it.each([403, 404])(
    "falls back to an empty summary on a %i",
    async (status) => {
      server.use(
        http.get("*/api/clinics/:id/summary", () =>
          HttpResponse.json({}, { status }),
        ),
      );
      const { result } = renderHookWithProviders(
        () => useClinicSummary("clinic-1"),
        { user: buildUser({ roles: ["admin"] }) },
      );

      await waitFor(() => expect(result.current.isSuccess).toBe(true));

      expect(result.current.data).toEqual({
        clinic: null,
        providerCount: 0,
        providers: [],
        topSpecialties: [],
        todayAppointmentCount: null,
      });
    },
  );

  it("surfaces a server error", async () => {
    server.use(
      http.get("*/api/clinics/:id/summary", () =>
        HttpResponse.json({ title: "Boom" }, { status: 500 }),
      ),
    );
    const { result } = renderHookWithProviders(
      () => useClinicSummary("clinic-1"),
      { user: buildUser({ roles: ["admin"] }) },
    );

    await waitFor(() => expect(result.current.isError).toBe(true));

    expect(result.current.error?.message).toBe("Boom");
  });

  it("returns an empty summary without a request when signed out", async () => {
    let requested = false;
    server.use(
      getGetClinicSummaryMockHandler(() => {
        requested = true;
        return getGetClinicSummaryResponseMock();
      }),
    );
    const { result } = renderHookWithProviders(() =>
      useClinicSummary("clinic-1"),
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(requested).toBe(false);
    expect(result.current.data?.clinic).toBeNull();
  });
});
