// @vitest-environment jsdom
import { waitFor } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ClinicResponse } from "@/lib/api";
import {
  getGetProviderBusySlotsMockHandler,
  getGetProviderSummaryMockHandler,
  getGetProviderSummaryResponseMock,
} from "@/lib/api/gen/providers/providers.msw";
import { getGetAppointmentSettingsMockHandler } from "@/lib/api/gen/reference-data/reference-data.msw";
import { buildAppointmentSettings } from "@/test/fixtures";
import { renderHookWithProviders } from "@/test/render";
import { server } from "@/test/server";
import { useProviderPanel } from "./api";

vi.mock("@/lib/auth/session", () => ({
  session: { getAccessToken: (): Promise<null> => Promise.resolve(null) },
}));

const CLINIC: ClinicResponse = {
  id: "clinic-1",
  name: "Central",
  address: null,
  phoneNumber: null,
};

function serveSummary(nextAvailableStart: string | null): void {
  server.use(
    getGetProviderSummaryMockHandler({
      ...getGetProviderSummaryResponseMock(),
      clinic: CLINIC,
      nextAvailableStart,
    }),
  );
}

function serveBusy(busyStartTimes: string[]): string[] {
  const dates: string[] = [];
  server.use(
    getGetProviderBusySlotsMockHandler(({ request }) => {
      const date = new URL(request.url).searchParams.get("date") ?? "";
      dates.push(date);
      return {
        providerId: "provider-1",
        date,
        appointmentDurationMinutes: 30,
        busyStartTimes,
      };
    }),
  );
  return dates;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-03-10T19:00:00Z"));
  server.use(
    getGetAppointmentSettingsMockHandler(
      buildAppointmentSettings({
        clinicOpeningTime: "09:00",
        clinicClosingTime: "11:00",
        appointmentDurationMinutes: 30,
      }),
    ),
  );
});

afterEach(() => {
  vi.useRealTimers();
});

describe("useProviderPanel", () => {
  it("combines the clinic, today's load on the clinic day and the server's next slot", async () => {
    serveSummary("2026-03-12T09:30:00+05:30");
    const dates = serveBusy(["2026-03-11T09:00:00+05:30"]);
    const { result } = renderHookWithProviders(() =>
      useProviderPanel("provider-1"),
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data).toEqual({
      clinic: CLINIC,
      todaySlots: { busy: 1, total: 4 },
      nextAvailableStart: "2026-03-12T09:30:00+05:30",
    });
    expect(dates).toEqual(["2026-03-11"]);
  });

  it("searches for the next free slot when the server has none", async () => {
    serveSummary(null);
    serveBusy(["2026-03-11T09:00:00+05:30"]);
    const { result } = renderHookWithProviders(() =>
      useProviderPanel("provider-1"),
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data?.nextAvailableStart).toBe(
      "2026-03-11T09:30:00+05:30",
    );
  });

  it("keeps the clinic when today's load cannot be loaded", async () => {
    serveSummary("2026-03-12T09:30:00+05:30");
    server.use(
      http.get("*/api/providers/:id/busy-slots", () =>
        HttpResponse.json({}, { status: 500 }),
      ),
    );
    const { result } = renderHookWithProviders(() =>
      useProviderPanel("provider-1"),
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data).toEqual({
      clinic: CLINIC,
      todaySlots: null,
      nextAvailableStart: "2026-03-12T09:30:00+05:30",
    });
  });

  it.each([403, 404])(
    "shows an empty panel without further requests on a %i",
    async (status) => {
      server.use(
        http.get("*/api/providers/:id/summary", () =>
          HttpResponse.json({}, { status }),
        ),
      );
      const dates = serveBusy([]);
      const { result } = renderHookWithProviders(() =>
        useProviderPanel("provider-1"),
      );

      await waitFor(() => expect(result.current.isSuccess).toBe(true));

      expect(result.current.data).toEqual({
        clinic: null,
        nextAvailableStart: null,
        todaySlots: null,
      });
      expect(dates).toEqual([]);
    },
  );
});
