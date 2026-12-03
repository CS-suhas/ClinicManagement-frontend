// @vitest-environment jsdom
import { waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { AppointmentListResponse } from "@/lib/api";
import { getSearchAppointmentsMockHandler } from "@/lib/api/gen/appointments/appointments.msw";
import { getGetAppointmentSettingsMockHandler } from "@/lib/api/gen/reference-data/reference-data.msw";
import {
  buildAppointment,
  buildAppointmentSettings,
  type Paged,
  paged,
  pageParam,
} from "@/test/fixtures";
import { renderHookWithProviders } from "@/test/render";
import { server } from "@/test/server";
import { useAppointmentRange, useAppointmentSettings } from "./api";
import type { AppointmentScope, DateWindow } from "./types";

vi.mock("@/lib/auth/session", () => ({
  session: { getAccessToken: (): Promise<null> => Promise.resolve(null) },
}));

const RANGE: DateWindow = {
  from: "2026-03-09T00:00:00+05:30",
  to: "2026-03-16T00:00:00+05:30",
};

function appointments(count: number, from = 0): AppointmentListResponse[] {
  return Array.from({ length: count }, (_, i) =>
    buildAppointment({ id: `a${from + i}` }),
  );
}

function trackSearches(
  respond: (page: number) => Paged<AppointmentListResponse>,
): URLSearchParams[] {
  const searches: URLSearchParams[] = [];
  server.use(
    getSearchAppointmentsMockHandler(({ request }) => {
      searches.push(new URL(request.url).searchParams);
      return respond(pageParam(request));
    }),
  );
  return searches;
}

describe("useAppointmentRange", () => {
  it.each<[string, AppointmentScope, Record<string, string>]>([
    [
      "clinic",
      { mode: "clinic", clinicId: "c1", clinicIds: ["c1"] },
      { ClinicId: "c1" },
    ],
    ["provider", { mode: "provider", providerId: "d1" }, { ProviderId: "d1" }],
    ["patient", { mode: "patient", patientId: "p1" }, { PatientId: "p1" }],
  ])("filters a %s scope by its id", async (_, scope, expected) => {
    const searches = trackSearches(() => paged([]));
    const { result } = renderHookWithProviders(() =>
      useAppointmentRange(RANGE, scope),
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    const params = Object.fromEntries(searches[0] ?? []);
    expect(params).toMatchObject({
      ...expected,
      From: RANGE.from,
      To: RANGE.to,
      Page: "1",
    });
    expect(
      ["ClinicId", "ProviderId", "PatientId"].filter((key) => key in params),
    ).toEqual(Object.keys(expected));
  });

  it("returns nothing without a request for a scope with no access", async () => {
    const searches = trackSearches(() => paged(appointments(1)));
    const { result } = renderHookWithProviders(() =>
      useAppointmentRange(RANGE, { mode: "none" }),
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data).toEqual([]);
    expect(searches).toEqual([]);
  });

  it("does not fetch without a range", async () => {
    const searches = trackSearches(() => paged([]));
    const { result } = renderHookWithProviders(() =>
      useAppointmentRange(null, { mode: "all", canWrite: true }),
    );

    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(result.current.fetchStatus).toBe("idle");
    expect(searches).toEqual([]);
  });

  it("sorts appointments by start time", async () => {
    trackSearches(() =>
      paged([
        buildAppointment({
          id: "late",
          appointmentDateTime: "2026-03-10T11:00:00+05:30",
        }),
        buildAppointment({
          id: "early",
          appointmentDateTime: "2026-03-10T03:00:00Z",
        }),
        buildAppointment({
          id: "mid",
          appointmentDateTime: "2026-03-10T10:00:00+05:30",
        }),
      ]),
    );
    const { result } = renderHookWithProviders(() =>
      useAppointmentRange(RANGE, { mode: "all", canWrite: true }),
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data?.map((a) => a.id)).toEqual([
      "early",
      "mid",
      "late",
    ]);
  });

  it("stops after a short page", async () => {
    const searches = trackSearches((page) =>
      page === 1
        ? paged(appointments(100), 150)
        : paged(appointments(20, 100), 150, 2),
    );
    const { result } = renderHookWithProviders(() =>
      useAppointmentRange(RANGE, { mode: "all", canWrite: true }),
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(searches.map((s) => s.get("Page"))).toEqual(["1", "2"]);
    expect(result.current.data).toHaveLength(120);
  });

  it("stops once the total is reached on a full page", async () => {
    const searches = trackSearches(() => paged(appointments(100), 100));
    const { result } = renderHookWithProviders(() =>
      useAppointmentRange(RANGE, { mode: "all", canWrite: true }),
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(searches).toHaveLength(1);
  });

  it("stops after twenty pages", async () => {
    const searches = trackSearches((page) =>
      paged(appointments(100, page * 100), 100_000, page),
    );
    const { result } = renderHookWithProviders(() =>
      useAppointmentRange(RANGE, { mode: "all", canWrite: true }),
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(searches).toHaveLength(20);
    expect(result.current.data).toHaveLength(2000);
  });
});

describe("useAppointmentSettings", () => {
  it("returns valid settings", async () => {
    const settings = buildAppointmentSettings();
    server.use(getGetAppointmentSettingsMockHandler(settings));
    const { result } = renderHookWithProviders(() => useAppointmentSettings());

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data).toEqual(settings);
  });

  it.each([
    [
      "a closing time before the opening time",
      { clinicOpeningTime: "17:00", clinicClosingTime: "09:00" },
    ],
    ["an unreadable opening time", { clinicOpeningTime: "9am" }],
    ["a zero duration", { appointmentDurationMinutes: 0 }],
  ])("reports an error for %s", async (_, overrides) => {
    server.use(
      getGetAppointmentSettingsMockHandler(buildAppointmentSettings(overrides)),
    );
    const { result } = renderHookWithProviders(() => useAppointmentSettings());

    await waitFor(() => expect(result.current.isError).toBe(true));

    expect(result.current.error?.message).toBe(
      "The API returned invalid appointment settings.",
    );
  });
});
