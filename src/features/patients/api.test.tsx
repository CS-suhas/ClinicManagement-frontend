// @vitest-environment jsdom
import { act, waitFor } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { describe, expect, it, vi } from "vitest";
import { getSearchAppointmentsMockHandler } from "@/lib/api/gen/appointments/appointments.msw";
import {
  getGetPatientAllergiesMockHandler,
  getGetPatientSummaryMockHandler,
  getGetPatientSummaryResponseMock,
} from "@/lib/api/gen/patients/patients.msw";
import { buildAppointment, paged, pageParam } from "@/test/fixtures";
import { buildUser, renderHookWithProviders } from "@/test/render";
import { server } from "@/test/server";
import {
  hiddenPatientSummary,
  loadPatientSummary,
  useDeletePatient,
  usePatientSummary,
  usePatientVisits,
} from "./api";

vi.mock("@/lib/auth/session", () => ({
  session: { getAccessToken: (): Promise<null> => Promise.resolve(null) },
}));

function serveAllergies(allergyIds: string[]): void {
  server.use(
    getGetPatientAllergiesMockHandler(
      allergyIds.map((allergyId) => ({
        id: `pa-${allergyId}`,
        allergyId,
        name: allergyId,
        severity: "MILD",
        notes: null,
      })),
    ),
  );
}

function trackDeletes(options: { failAllergy?: string } = {}): string[] {
  const calls: string[] = [];
  server.use(
    http.delete("*/api/patients/:id/allergies/:allergyId", ({ params }) => {
      calls.push(`allergy:${String(params.allergyId)}`);
      return params.allergyId === options.failAllergy
        ? HttpResponse.json({ title: "Allergy delete failed" }, { status: 500 })
        : new HttpResponse(null, { status: 204 });
    }),
    http.delete("*/api/patients/:id", ({ params }) => {
      calls.push(`patient:${String(params.id)}`);
      return new HttpResponse(null, { status: 204 });
    }),
  );
  return calls;
}

describe("useDeletePatient", () => {
  it("refuses to delete a patient with appointments", async () => {
    const calls = trackDeletes();
    let patientFilter: string | null = null;
    server.use(
      getSearchAppointmentsMockHandler(({ request }) => {
        patientFilter = new URL(request.url).searchParams.get("PatientId");
        return paged([buildAppointment()], 2);
      }),
    );
    const { result } = renderHookWithProviders(() => useDeletePatient());

    await expect(
      act(() => result.current.mutateAsync("patient-1")),
    ).rejects.toThrow("Cannot delete: patient has 2 appointment(s).");

    expect(patientFilter).toBe("patient-1");
    expect(calls).toEqual([]);
  });

  it("removes every allergy before deleting the patient", async () => {
    const calls = trackDeletes();
    server.use(getSearchAppointmentsMockHandler(paged([], 0)));
    serveAllergies(["peanut", "latex"]);
    const { result } = renderHookWithProviders(() => useDeletePatient());

    await act(() => result.current.mutateAsync("patient-1"));

    expect(calls.slice(0, 2).sort()).toEqual([
      "allergy:latex",
      "allergy:peanut",
    ]);
    expect(calls[2]).toBe("patient:patient-1");
  });

  it("deletes a patient with no allergies", async () => {
    const calls = trackDeletes();
    server.use(getSearchAppointmentsMockHandler(paged([], 0)));
    serveAllergies([]);
    const { result } = renderHookWithProviders(() => useDeletePatient());

    await act(() => result.current.mutateAsync("patient-1"));

    expect(calls).toEqual(["patient:patient-1"]);
  });

  it("keeps the patient when an allergy cannot be removed", async () => {
    const calls = trackDeletes({ failAllergy: "latex" });
    server.use(getSearchAppointmentsMockHandler(paged([], 0)));
    serveAllergies(["peanut", "latex"]);
    const { result } = renderHookWithProviders(() => useDeletePatient());

    await expect(
      act(() => result.current.mutateAsync("patient-1")),
    ).rejects.toThrow("Allergy delete failed");

    expect(calls).not.toContain("patient:patient-1");
  });
});

describe("usePatientVisits", () => {
  it("collects appointments across pages until the total is reached", async () => {
    const pages: number[] = [];
    server.use(
      getSearchAppointmentsMockHandler(({ request }) => {
        const page = pageParam(request);
        pages.push(page);
        return page === 1
          ? paged([buildAppointment({ id: "a1", patientId: "p1" })], 2)
          : paged([buildAppointment({ id: "a2", patientId: "p2" })], 2, 2);
      }),
    );
    const { result } = renderHookWithProviders(() =>
      usePatientVisits(["p1", "p2"]),
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(pages).toEqual([1, 2]);
    expect([...(result.current.data?.keys() ?? [])].sort()).toEqual([
      "p1",
      "p2",
    ]);
  });

  it("stops at an empty page even if the total says there are more", async () => {
    const pages: number[] = [];
    server.use(
      getSearchAppointmentsMockHandler(({ request }) => {
        const page = pageParam(request);
        pages.push(page);
        return page === 1
          ? paged([buildAppointment({ patientId: "p1" })], 99)
          : paged([], 99, page);
      }),
    );
    const { result } = renderHookWithProviders(() => usePatientVisits(["p1"]));

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(pages).toEqual([1, 2]);
  });

  it("does not fetch without patients", async () => {
    let requested = false;
    server.use(
      getSearchAppointmentsMockHandler(() => {
        requested = true;
        return paged([], 0);
      }),
    );
    const { result } = renderHookWithProviders(() => usePatientVisits([]));

    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(result.current.fetchStatus).toBe("idle");
    expect(requested).toBe(false);
  });
});

describe("loadPatientSummary", () => {
  it("returns the summary from the API", async () => {
    const summary = getGetPatientSummaryResponseMock();
    server.use(getGetPatientSummaryMockHandler(summary));

    await expect(loadPatientSummary("patient-1")).resolves.toEqual(summary);
  });

  it.each([403, 404])("hides everything on a %i", async (status) => {
    server.use(
      http.get("*/api/patients/:id/summary", () =>
        HttpResponse.json({}, { status }),
      ),
    );

    await expect(loadPatientSummary("patient-1")).resolves.toEqual(
      hiddenPatientSummary,
    );
  });

  it("rethrows a server error", async () => {
    server.use(
      http.get("*/api/patients/:id/summary", () =>
        HttpResponse.json({ title: "Boom" }, { status: 500 }),
      ),
    );

    await expect(loadPatientSummary("patient-1")).rejects.toThrow("Boom");
  });
});

describe("usePatientSummary", () => {
  it("loads the summary for a signed-in user", async () => {
    const summary = getGetPatientSummaryResponseMock();
    server.use(getGetPatientSummaryMockHandler(summary));
    const { result } = renderHookWithProviders(
      () => usePatientSummary("patient-1"),
      { user: buildUser({ roles: ["doctor"] }) },
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data).toEqual(summary);
  });

  it("returns the hidden summary without a request when signed out", async () => {
    let requested = false;
    server.use(
      getGetPatientSummaryMockHandler(() => {
        requested = true;
        return getGetPatientSummaryResponseMock();
      }),
    );
    const { result } = renderHookWithProviders(() =>
      usePatientSummary("patient-1"),
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(requested).toBe(false);
    expect(result.current.data).toEqual(hiddenPatientSummary);
  });
});
