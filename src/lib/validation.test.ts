import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { z } from "zod";
import { pastDate, requiredEmail, requiredPhone } from "@/lib/validation";

function issues(schema: z.ZodType, value: unknown): string[] {
  const result = schema.safeParse(value);
  return result.success ? [] : result.error.issues.map((i) => i.message);
}

describe("pastDate", () => {
  const schema = pastDate("Date of birth");

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-02T06:00:00Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each(["", "   "])("requires a value for %j", (value) => {
    expect(issues(schema, value)).toContain("Date of birth is required");
  });

  it("rejects an unparseable date", () => {
    expect(issues(schema, "not-a-date")).toContain("Invalid date");
  });

  it.each(["1990-05-17", "2026-12-01", "2026-12-02", "2024-02-29"])(
    "accepts %s",
    (value) => {
      expect(schema.safeParse(value).success).toBe(true);
    },
  );

  it.each(["2026-12-03", "2027-01-01"])("rejects future date %s", (value) => {
    expect(issues(schema, value)).toEqual([
      "Date of birth cannot be in the future",
    ]);
  });

  it("trims surrounding whitespace", () => {
    expect(schema.parse("  1990-05-17  ")).toBe("1990-05-17");
  });

  it("rejects tomorrow one minute before clinic midnight", () => {
    vi.setSystemTime(new Date("2026-12-02T18:29:00Z"));
    expect(issues(schema, "2026-12-03")).toEqual([
      "Date of birth cannot be in the future",
    ]);
  });

  it.each([
    ["just after clinic midnight", "2026-12-02T18:31:00Z", "2026-12-03"],
    ["at 00:30 clinic time", "2026-12-01T19:00:00Z", "2026-12-02"],
    ["on new year's day in the clinic", "2026-12-31T18:45:00Z", "2027-01-01"],
  ])("accepts the clinic's today %s", (_label, now, value) => {
    vi.setSystemTime(new Date(now));
    expect(schema.safeParse(value).success).toBe(true);
  });
});

describe("requiredPhone", () => {
  const schema = requiredPhone();

  it.each([
    "0771234567",
    "+94 77 123 4567",
    "(011) 234-5678",
    "1234567",
    "+9477123456789012345",
  ])("accepts %s", (value) => {
    expect(schema.safeParse(value).success).toBe(true);
  });

  it("trims surrounding whitespace", () => {
    expect(schema.parse("  0771234567 ")).toBe("0771234567");
  });

  it.each(["", "   "])("requires a value for %j", (value) => {
    expect(issues(schema, value)).toContain("Phone number is required");
  });

  it.each([
    ["too short", "123456"],
    ["too long", "+94771234567890123456"],
    ["letters", "077-CALL-NOW"],
    ["other symbols", "077.123.4567"],
  ])("rejects %s", (_label, value) => {
    expect(issues(schema, value)).toEqual(["Invalid phone number"]);
  });
});

describe("requiredEmail", () => {
  const schema = requiredEmail();

  it.each(["a@b.co", "jane.doe+clinic@mail.example.lk"])(
    "accepts %s",
    (value) => {
      expect(schema.safeParse(value).success).toBe(true);
    },
  );

  it("trims surrounding whitespace before validating", () => {
    expect(schema.parse("  a@b.co  ")).toBe("a@b.co");
  });

  it.each(["", "   "])("reports a missing value for %j", (value) => {
    expect(issues(schema, value)).toContain("Email is required");
  });

  it.each([
    ["no at sign", "jane.example.com"],
    ["no domain dot", "jane@example"],
    ["inner space", "jane doe@example.com"],
    ["two at signs", "jane@@example.com"],
    ["missing local part", "@example.com"],
  ])("rejects %s", (_label, value) => {
    expect(issues(schema, value)).toEqual(["Invalid email"]);
  });
});
