import { describe, expect, it } from "vitest";
import {
  canAccessRoute,
  isOnboardingExempt,
  needsOnboarding,
} from "./permissions";
import type { VerificationStatus } from "./schemas";
import { ROLES, type Role } from "./schemas";

type OnboardingUser = Parameters<typeof needsOnboarding>[0];

function provider(
  verificationStatus: VerificationStatus,
): NonNullable<OnboardingUser>["provider"] {
  return { id: "prov-1", clinicId: "clinic-1", verificationStatus };
}

describe("canAccessRoute", () => {
  const routeCases: [string, readonly Role[]][] = [
    ["/dashboard", ROLES],
    ["/appointments", ROLES],
    ["/clinics", ["admin"]],
    ["/clinics/123", ROLES],
    ["/providers", ["admin"]],
    ["/patients", ["admin", "doctor"]],
    ["/patients/123", ["admin", "doctor", "patient"]],
    ["/allergies", ["admin"]],
    ["/approvals", ["admin"]],
    ["/my-clinic", ["doctor"]],
    ["/clinic-doctors", ["clinicadmin"]],
    ["/doctors", ROLES],
    ["/onboarding", ROLES],
    ["/onboarding/patient", ROLES],
  ];

  const cases = routeCases.flatMap(([path, allowed]) =>
    ROLES.map((role) => ({ path, role, expected: allowed.includes(role) })),
  );

  it.each(cases)("$role on $path → $expected", ({ path, role, expected }) => {
    expect(canAccessRoute({ roles: [role] }, path)).toBe(expected);
  });

  it("denies a signed-out user on every route", () => {
    for (const [path] of routeCases) {
      expect(canAccessRoute(null, path)).toBe(false);
    }
  });

  it.each(["/unknown", "/", "/login", "/patientsx", "/my-clinic-old"])(
    "denies unknown path %s",
    (path) => {
      expect(canAccessRoute({ roles: ["admin"] }, path)).toBe(false);
    },
  );

  it("allows a user with no roles on routes open to everyone", () => {
    expect(canAccessRoute({ roles: [] }, "/dashboard")).toBe(true);
    expect(canAccessRoute({ roles: [] }, "/clinics/123")).toBe(true);
  });

  it("denies a user with no roles on role-restricted routes", () => {
    expect(canAccessRoute({ roles: [] }, "/clinics")).toBe(false);
    expect(canAccessRoute({ roles: [] }, "/patients/123")).toBe(false);
  });

  it("allows when any one of several roles matches", () => {
    expect(
      canAccessRoute({ roles: ["patient", "clinicadmin"] }, "/clinic-doctors"),
    ).toBe(true);
  });

  it("applies the parent route's rules to deeper paths", () => {
    expect(
      canAccessRoute({ roles: ["patient"] }, "/patients/123/history"),
    ).toBe(true);
    expect(canAccessRoute({ roles: ["patient"] }, "/allergies/5/edit")).toBe(
      false,
    );
    expect(canAccessRoute({ roles: ["admin"] }, "/allergies/5/edit")).toBe(
      true,
    );
    expect(canAccessRoute({ roles: ["patient"] }, "/dashboard/x")).toBe(true);
  });

  it("treats a trailing slash on /clinics as the admin-only list", () => {
    expect(canAccessRoute({ roles: ["patient"] }, "/clinics/")).toBe(false);
    expect(canAccessRoute({ roles: ["admin"] }, "/clinics/")).toBe(true);
  });
});

describe("needsOnboarding", () => {
  it("is false for a signed-out user", () => {
    expect(needsOnboarding(null)).toBe(false);
  });

  it("is true for a user with no roles", () => {
    expect(needsOnboarding({ roles: [], patient: null, provider: null })).toBe(
      true,
    );
  });

  it("is true for a user with no roles even when linked records exist", () => {
    expect(
      needsOnboarding({
        roles: [],
        patient: { id: "pat-1" },
        provider: provider("VERIFIED"),
      }),
    ).toBe(true);
  });

  it.each<[VerificationStatus, boolean]>([
    ["PENDING", true],
    ["REJECTED", true],
    ["VERIFIED", false],
  ])("provider %s without a patient record → %s", (status, expected) => {
    expect(
      needsOnboarding({
        roles: ["doctor"],
        patient: null,
        provider: provider(status),
      }),
    ).toBe(expected);
  });

  it.each<VerificationStatus>(["PENDING", "REJECTED"])(
    "is false for a %s provider who also has a patient record",
    (status) => {
      expect(
        needsOnboarding({
          roles: ["patient"],
          patient: { id: "pat-1" },
          provider: provider(status),
        }),
      ).toBe(false);
    },
  );

  it("is false for a user with roles and no provider", () => {
    expect(
      needsOnboarding({
        roles: ["patient"],
        patient: { id: "pat-1" },
        provider: null,
      }),
    ).toBe(false);
    expect(
      needsOnboarding({ roles: ["admin"], patient: null, provider: null }),
    ).toBe(false);
  });
});

describe("isOnboardingExempt", () => {
  it.each([
    "/",
    "/login",
    "/login/callback",
    "/onboarding",
    "/onboarding/patient",
    "/doctors",
    "/doctors/42",
    "/clinics/7",
    "/clinics/7/doctors",
  ])("exempts %s", (path) => {
    expect(isOnboardingExempt(path)).toBe(true);
  });

  it.each([
    "/clinics",
    "/clinics/",
    "/dashboard",
    "/appointments",
    "/login/other",
    "/patients/1",
    "/doctorsx",
  ])("does not exempt %s", (path) => {
    expect(isOnboardingExempt(path)).toBe(false);
  });
});
