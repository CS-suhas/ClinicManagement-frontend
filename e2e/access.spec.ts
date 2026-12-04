import type { Page } from "@playwright/test";
import { NAV_ITEMS, ROUTE_ROLES } from "@/features/auth/permissions";
import { ROLES, type Role } from "@/features/auth/schemas";
import { expect, test } from "./fixtures";
import type { MockApi } from "./mock-api";
import {
  buildAppointment,
  clinic,
  mockEmptyPages,
  pageOf,
  patient,
  USERS,
} from "./support/shell";

type Route = keyof typeof ROUTE_ROLES;

type RoutePage = {
  path: string;
  heading: string;
  headingFor?: Partial<Record<Role, string>>;
  prepare?: (api: MockApi) => void;
};

const PAGES: Partial<Record<Route, RoutePage>> = {
  "/dashboard": { path: "/dashboard", heading: "Dashboard" },
  "/appointments": { path: "/appointments", heading: "Appointments" },
  "/clinics": { path: "/clinics", heading: "Clinics" },
  "/clinics/[id]": { path: `/clinics/${clinic.id}`, heading: clinic.name },
  "/providers": { path: "/providers", heading: "Providers" },
  "/patients": {
    path: "/patients",
    heading: "Patients",
    headingFor: { doctor: "My patients" },
  },
  "/patients/[id]": {
    path: `/patients/${patient.id}`,
    heading: `${patient.firstName} ${patient.lastName}`,
    prepare: (api): void => {
      api.on("GET", "/api/appointments/search", pageOf([buildAppointment()]));
    },
  },
  "/allergies": { path: "/allergies", heading: "Allergies" },
  "/approvals": { path: "/approvals", heading: "Doctor approvals" },
  "/my-clinic": { path: "/my-clinic", heading: "My clinic" },
  "/clinic-doctors": { path: "/clinic-doctors", heading: clinic.name },
};

const ROUTES = (Object.keys(ROUTE_ROLES) as Route[]).flatMap((route) => {
  const page = PAGES[route];
  return page ? [{ route, ...page }] : [];
});

function allows(route: Route, role: Role): boolean {
  const required: readonly Role[] | null = ROUTE_ROLES[route];
  return required === null || required.includes(role);
}

function navLabels(role: Role): string[] {
  return NAV_ITEMS.filter(
    (item) => item.roles === null || item.roles.includes(role),
  ).map((item) => item.label);
}

function mainNav(page: Page): ReturnType<Page["getByRole"]> {
  return page.getByRole("navigation", { name: "Main" });
}

test("every guarded route is covered by the matrix", () => {
  const skipped = (Object.keys(ROUTE_ROLES) as Route[]).filter(
    (route) => !PAGES[route],
  );
  expect(skipped).toEqual(["/doctors", "/onboarding", "/onboarding/patient"]);
});

for (const role of ROLES) {
  test.describe(`signed in as ${role}`, () => {
    test.beforeEach(async ({ api, signInAs }) => {
      mockEmptyPages(api);
      await signInAs(USERS[role]);
    });

    test("shows only the nav items for the role", async ({ page }) => {
      await page.goto("/dashboard");

      await expect(mainNav(page).getByRole("link")).toHaveText(navLabels(role));
    });

    for (const { route, path, heading, headingFor, prepare } of ROUTES) {
      if (allows(route, role)) {
        test(`opens ${route}`, async ({ page, api }) => {
          prepare?.(api);
          await page.goto(path);

          await expect(
            page.getByRole("heading", {
              level: 1,
              name: headingFor?.[role] ?? heading,
            }),
          ).toBeVisible();
          await expect(page.getByText("No access")).toHaveCount(0);
        });
      } else {
        test(`blocks ${route}`, async ({ page }) => {
          await page.goto(path);

          const blocked = page.getByRole("alert").filter({
            hasText: "No access",
          });
          await expect(blocked).toContainText(
            "You don't have access to this page.",
          );
          await blocked.getByRole("link", { name: "Go to dashboard" }).click();
          await expect(page).toHaveURL("/dashboard");
          await expect(
            page.getByRole("heading", { level: 1, name: "Dashboard" }),
          ).toBeVisible();
        });
      }
    }
  });
}

test.describe("signed out", () => {
  test.beforeEach(async ({ page }) => {
    await page.route("**/auth/**", (route) => route.abort());
  });

  for (const { route, path } of ROUTES) {
    test(`sends ${route} to sign in`, async ({ page, api }) => {
      await page.goto(path);

      await expect(page).toHaveURL(`/login?next=${encodeURIComponent(path)}`);
      await expect(mainNav(page)).toHaveCount(0);
      expect(api.callsTo("GET", "/api/me")).toEqual([]);
    });
  }
});
