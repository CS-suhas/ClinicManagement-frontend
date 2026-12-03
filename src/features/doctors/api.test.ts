import { HttpResponse, http } from "msw";
import { describe, expect, it, vi } from "vitest";
import type { AppointmentSettingsResponse } from "@/lib/api";
import { getGetProviderBusySlotsMockHandler } from "@/lib/api/gen/providers/providers.msw";
import { getGetAppointmentSettingsMockHandler } from "@/lib/api/gen/reference-data/reference-data.msw";
import { buildAppointmentSettings } from "@/test/fixtures";
import { server } from "@/test/server";
import { fetchProviderBusyCount, resolveNextFreeSlot } from "./api";

vi.mock("@/lib/auth/session", () => ({
  session: { getAccessToken: (): Promise<null> => Promise.resolve(null) },
}));

const SETTINGS = buildAppointmentSettings({
  clinicOpeningTime: "09:00",
  clinicClosingTime: "11:00",
  appointmentDurationMinutes: 30,
});

const ALL_DAY = [
  "T09:00:00+05:30",
  "T09:30:00+05:30",
  "T10:00:00+05:30",
  "T10:30:00+05:30",
];

function serveSettings(settings: AppointmentSettingsResponse = SETTINGS): void {
  server.use(getGetAppointmentSettingsMockHandler(settings));
}

function serveBusy(busyByDay: Record<string, string[]>): string[] {
  const requested: string[] = [];
  server.use(
    getGetProviderBusySlotsMockHandler(({ request, params }) => {
      const date = new URL(request.url).searchParams.get("date") ?? "";
      requested.push(`${String(params.id)}@${date}`);
      return {
        providerId: String(params.id),
        date,
        appointmentDurationMinutes: 30,
        busyStartTimes: busyByDay[date] ?? [],
      };
    }),
  );
  return requested;
}

function fullDay(date: string): string[] {
  return ALL_DAY.map((time) => `${date}${time}`);
}

describe("resolveNextFreeSlot", () => {
  it("returns the server hint without any request", async () => {
    let requested = false;
    server.use(
      http.get("*/api/appointment-settings", () => {
        requested = true;
        return HttpResponse.json(SETTINGS);
      }),
    );

    const slot = await resolveNextFreeSlot(
      "provider-1",
      "2026-03-12T10:00:00+05:30",
      Date.parse("2026-03-10T03:00:00Z"),
    );

    expect(slot).toBe("2026-03-12T10:00:00+05:30");
    expect(requested).toBe(false);
  });

  it("skips past and busy slots today", async () => {
    serveSettings();
    const requested = serveBusy({
      "2026-03-10": ["2026-03-10T09:30:00+05:30"],
    });

    const slot = await resolveNextFreeSlot(
      "provider-1",
      null,
      Date.parse("2026-03-10T03:40:00Z"),
    );

    expect(slot).toBe("2026-03-10T10:00:00+05:30");
    expect(requested).toEqual(["provider-1@2026-03-10"]);
  });

  it("moves to the next day when today is full", async () => {
    serveSettings();
    const requested = serveBusy({ "2026-03-10": fullDay("2026-03-10") });

    const slot = await resolveNextFreeSlot(
      "provider-1",
      null,
      Date.parse("2026-03-10T03:00:00Z"),
    );

    expect(slot).toBe("2026-03-11T09:00:00+05:30");
    expect(requested).toEqual([
      "provider-1@2026-03-10",
      "provider-1@2026-03-11",
    ]);
  });

  it("starts from the clinic day after clinic midnight even if UTC is still the previous day", async () => {
    serveSettings();
    const requested = serveBusy({});

    const slot = await resolveNextFreeSlot(
      "provider-1",
      null,
      Date.parse("2026-03-10T18:45:00Z"),
    );

    expect(requested[0]).toBe("provider-1@2026-03-11");
    expect(slot).toBe("2026-03-11T09:00:00+05:30");
  });

  it("stays on the clinic day just before clinic midnight", async () => {
    serveSettings();
    const requested = serveBusy({});

    await resolveNextFreeSlot(
      "provider-1",
      null,
      Date.parse("2026-03-10T18:29:00Z"),
    );

    expect(requested[0]).toBe("provider-1@2026-03-10");
  });

  it("gives up after searching seven days", async () => {
    serveSettings();
    const days = [
      "2026-03-07",
      "2026-03-08",
      "2026-03-09",
      "2026-03-10",
      "2026-03-11",
      "2026-03-12",
      "2026-03-13",
    ];
    const requested = serveBusy(
      Object.fromEntries(days.map((day) => [day, fullDay(day)])),
    );

    const slot = await resolveNextFreeSlot(
      "provider-1",
      null,
      Date.parse("2026-03-07T00:00:00Z"),
    );

    expect(slot).toBeNull();
    expect(requested).toEqual(days.map((day) => `provider-1@${day}`));
  });

  it("returns null when the settings cannot be loaded", async () => {
    server.use(
      http.get("*/api/appointment-settings", () =>
        HttpResponse.json({}, { status: 500 }),
      ),
    );

    await expect(
      resolveNextFreeSlot(
        "provider-1",
        null,
        Date.parse("2026-03-10T03:00:00Z"),
      ),
    ).resolves.toBeNull();
  });

  it("returns null when busy slots cannot be loaded", async () => {
    serveSettings();
    server.use(
      http.get("*/api/providers/:id/busy-slots", () =>
        HttpResponse.json({}, { status: 503 }),
      ),
    );

    await expect(
      resolveNextFreeSlot(
        "provider-1",
        null,
        Date.parse("2026-03-10T03:00:00Z"),
      ),
    ).resolves.toBeNull();
  });
});

describe("fetchProviderBusyCount", () => {
  it("counts busy slots against the day's slot total", async () => {
    serveSettings();
    const requested = serveBusy({
      "2026-03-10": ["2026-03-10T09:00:00+05:30", "2026-03-10T10:30:00+05:30"],
    });

    await expect(
      fetchProviderBusyCount("provider-1", "2026-03-10"),
    ).resolves.toEqual({ busy: 2, total: 4 });
    expect(requested).toEqual(["provider-1@2026-03-10"]);
  });

  it("returns null when the busy slots cannot be loaded", async () => {
    serveSettings();
    server.use(
      http.get("*/api/providers/:id/busy-slots", () =>
        HttpResponse.json({}, { status: 500 }),
      ),
    );

    await expect(
      fetchProviderBusyCount("provider-1", "2026-03-10"),
    ).resolves.toBeNull();
  });
});
