import { describe, expect, it } from "vitest";
import {
  ageInYears,
  clinicDateKey,
  clinicWallToIso,
  formatTime,
  toDateTimeLocal,
} from "@/lib/datetime";

function at(iso: string): number {
  return Date.parse(iso);
}

describe("clinicWallToIso", () => {
  it.each([
    ["2026-12-02T09:30", "2026-12-02T09:30:00+05:30"],
    ["2026-12-02T09:30:45", "2026-12-02T09:30:45+05:30"],
    ["2026-12-02T00:00", "2026-12-02T00:00:00+05:30"],
    ["2026-12-31T23:59", "2026-12-31T23:59:00+05:30"],
    ["2028-02-29T12:00", "2028-02-29T12:00:00+05:30"],
  ])("converts %s to %s", (local, expected) => {
    expect(clinicWallToIso(local)).toBe(expected);
  });

  it.each([
    ["1990-05-17T08:00", "1990-05-17T08:00:00+05:30"],
    ["1996-07-01T12:00", "1996-07-01T12:00:00+06:30"],
    ["2000-01-01T00:00", "2000-01-01T00:00:00+06:00"],
    ["1996-10-25T22:00", "1996-10-25T22:00:00+06:30"],
    ["2006-04-14T12:00", "2006-04-14T12:00:00+06:00"],
    ["2006-04-14T20:00", "2006-04-14T20:00:00+06:00"],
    ["2006-04-16T12:00", "2006-04-16T12:00:00+05:30"],
  ])("uses the clinic's historical offset for %s", (local, expected) => {
    expect(clinicWallToIso(local)).toBe(expected);
  });

  it("produces the instant at clinic midnight", () => {
    expect(at(clinicWallToIso("2026-12-02T00:00"))).toBe(
      at("2026-12-01T18:30:00Z"),
    );
  });

  it.each(["", "not a date", "2026-12-02", "2026-12-02 09:30", "09:30"])(
    "returns an empty string for %j",
    (local) => {
      expect(clinicWallToIso(local)).toBe("");
    },
  );
});

describe("clinicDateKey", () => {
  it.each([
    ["2026-12-02T06:00:00Z", "2026-12-02"],
    ["2026-12-02T18:29:59.999Z", "2026-12-02"],
    ["2026-12-02T18:30:00Z", "2026-12-03"],
    ["2026-12-01T19:00:00Z", "2026-12-02"],
    ["2026-12-31T18:29:00Z", "2026-12-31"],
    ["2026-12-31T18:30:00Z", "2027-01-01"],
    ["2028-02-28T18:30:00Z", "2028-02-29"],
    ["2028-02-29T18:30:00Z", "2028-03-01"],
    ["2000-01-01T17:59:00Z", "2000-01-01"],
    ["2000-01-01T18:00:00Z", "2000-01-02"],
  ])("puts %s on clinic day %s", (instant, expected) => {
    expect(clinicDateKey(at(instant))).toBe(expected);
  });
});

describe("toDateTimeLocal", () => {
  it("returns an empty string for an empty value", () => {
    expect(toDateTimeLocal("")).toBe("");
  });

  it.each([
    ["2026-12-01T18:30:00Z", "2026-12-02T00:00"],
    ["2026-12-02T04:00:59Z", "2026-12-02T09:30"],
    ["2026-12-02T09:30:00+05:30", "2026-12-02T09:30"],
    ["2026-12-02T09:30:00-05:00", "2026-12-02T20:00"],
    ["2026-12-31T18:45:00Z", "2027-01-01T00:15"],
    ["2000-01-01T00:00:00Z", "2000-01-01T06:00"],
  ])("shows %s as clinic wall clock %s", (iso, expected) => {
    expect(toDateTimeLocal(iso)).toBe(expected);
  });

  it.each([
    "2026-12-02T00:00",
    "2026-12-02T23:59",
    "2027-01-01T00:00",
    "2000-01-01T08:15",
  ])("round-trips %s through clinicWallToIso", (local) => {
    expect(toDateTimeLocal(clinicWallToIso(local))).toBe(local);
  });
});

describe("formatTime", () => {
  it.each(["", "not a date"])("returns an empty string for %j", (iso) => {
    expect(formatTime(iso)).toBe("");
  });

  it("shows the clinic wall-clock time", () => {
    expect(formatTime("2026-12-02T04:00:00Z")).toMatch(/9:30/);
  });
});

describe("ageInYears", () => {
  it.each([
    ["1990-05-17", "2026-12-02T06:00:00Z", 36],
    ["2026-12-02", "2026-12-02T06:00:00Z", 0],
    ["2000-12-02", "2026-12-01T12:00:00Z", 25],
    ["2000-12-02", "2026-12-02T12:00:00Z", 26],
    ["2000-02-29", "2027-02-28T06:00:00Z", 26],
    ["2000-02-29", "2027-03-01T06:00:00Z", 27],
  ])("is %s born, at %s, %i years old", (dob, now, expected) => {
    expect(ageInYears(dob, at(now))).toBe(expected);
  });

  it("turns a year older at clinic midnight on the birthday", () => {
    expect(ageInYears("2000-12-02", at("2026-12-01T19:00:00Z"))).toBe(26);
  });

  it("is not yet a year older just before clinic midnight", () => {
    expect(ageInYears("2000-12-02", at("2026-12-01T18:29:00Z"))).toBe(25);
  });

  it("returns null for a birth date in the future", () => {
    expect(ageInYears("2027-01-01", at("2026-12-02T06:00:00Z"))).toBeNull();
  });

  it.each(["", "2026-1-2", "2026-02-30", "1990-05-17T00:00", "17/05/1990"])(
    "returns null for %j",
    (dob) => {
      expect(ageInYears(dob, at("2026-12-02T06:00:00Z"))).toBeNull();
    },
  );
});
