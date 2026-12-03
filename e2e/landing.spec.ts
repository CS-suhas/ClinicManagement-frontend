import type { Locator, Page } from "@playwright/test";
import {
  buildClinic,
  buildMe,
  buildProvider,
  buildSettings,
  expect,
  test,
} from "./fixtures";
import type { MockApi } from "./mock-api";
import {
  buildAppointmentListItem,
  buildDashboard,
  buildDirectory,
} from "./support/directory";

const NOW = new Date("2026-12-10T03:30:00Z");

const patientUser = buildMe({
  roles: ["patient"],
  displayName: "Ada Silva",
  patient: { id: "patient-1" },
});

function quickLinks(page: Page): Locator {
  return page.getByRole("region", { name: "Get started" }).getByRole("link");
}

function searchInput(page: Page): Locator {
  return page.getByRole("searchbox", {
    name: "Search doctors by name, specialty or place",
  });
}

function mockDirectory(api: MockApi): void {
  api
    .on("GET", "/api/clinics", [buildClinic()])
    .on(
      "GET",
      "/api/providers/directory",
      buildDirectory([
        buildProvider(),
        buildProvider({
          id: "provider-2",
          firstName: "Amara",
          lastName: "Fernando",
          specialty: "Cardiology",
        }),
      ]),
    )
    .on("GET", "/api/appointment-settings", buildSettings());
}

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: NOW });
  await page.clock.resume();
});

test.describe("landing page", () => {
  test("a signed-out visitor sees the search and sign-in prompts", async ({
    page,
    api,
  }) => {
    await page.goto("/");

    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "Good care starts with the right doctor",
      }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Sign in" })).toHaveAttribute(
      "href",
      "/login",
    );
    await expect(
      page.getByRole("link", { name: "Register to start seeing patients" }),
    ).toHaveAttribute("href", "/providers");
    await expect(searchInput(page)).toBeVisible();
    await expect(page.getByRole("region", { name: "Get started" })).toHaveCount(
      0,
    );
    expect(api.callsTo("GET", "/api/me")).toEqual([]);
  });

  test("searching takes the visitor to matching doctors", async ({
    page,
    api,
  }) => {
    mockDirectory(api);
    await page.goto("/");

    await searchInput(page).fill("  cardio  ");
    await page.getByRole("button", { name: "Find doctors" }).click();

    await expect(page).toHaveURL(/\/doctors\?q=cardio$/);
    await expect(
      page.getByRole("textbox", {
        name: "Search by doctor, specialty or place",
      }),
    ).toHaveValue("cardio");
    await expect(
      page.getByRole("heading", { level: 2, name: "1 doctor available" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Dr. Amara Fernando" }),
    ).toBeVisible();
  });

  test("an empty search browses every doctor", async ({ page, api }) => {
    mockDirectory(api);
    await page.goto("/");

    await searchInput(page).press("Enter");

    await expect(page).toHaveURL(/\/doctors$/);
    await expect(
      page.getByRole("heading", { level: 2, name: "2 doctors available" }),
    ).toBeVisible();
  });

  test("a patient sees their next visit and patient shortcuts", async ({
    page,
    api,
    signInAs,
  }) => {
    await signInAs(patientUser);
    api.on(
      "GET",
      "/api/me/dashboard",
      buildDashboard({
        patient: {
          nextAppointment: buildAppointmentListItem(),
          upcomingAppointmentCount: 2,
          recentDecisions: [],
        },
      }),
    );

    await page.goto("/");

    await expect(page.getByText("Welcome back, Ada Silva")).toBeVisible();
    await expect(
      page.getByRole("banner").getByRole("link", { name: "Dashboard" }),
    ).toHaveAttribute("href", "/dashboard");
    await expect(page.getByRole("link", { name: "Sign in" })).toHaveCount(0);
    await expect(
      page.getByRole("link", { name: "Register to start seeing patients" }),
    ).toHaveCount(0);

    const welcome = page.getByRole("region", { name: "Get started" });
    await expect(welcome.getByText("Next visit · in 2 days")).toBeVisible();
    await expect(
      welcome.getByRole("button", { name: "Nimal Perera, show details" }),
    ).toBeVisible();
    await expect(
      welcome.getByRole("link", { name: /Book appointment/ }),
    ).toHaveAttribute("href", "/appointments?book=1");
    await expect(
      welcome.getByRole("link", { name: /My appointments/ }),
    ).toContainText("2");
  });

  test("a patient with nothing booked is pointed to the directory", async ({
    page,
    api,
    signInAs,
  }) => {
    await signInAs(patientUser);
    api.on(
      "GET",
      "/api/me/dashboard",
      buildDashboard({
        patient: {
          nextAppointment: null,
          upcomingAppointmentCount: 0,
          recentDecisions: [],
        },
      }),
    );

    await page.goto("/");

    const welcome = page.getByRole("region", { name: "Get started" });
    await expect(welcome.getByText("No upcoming visits.")).toBeVisible();
    await expect(
      welcome.getByRole("link", { name: "Find a doctor" }),
    ).toHaveAttribute("href", "/doctors");
  });

  test("a new account is asked to finish setting up", async ({
    page,
    signInAs,
  }) => {
    await signInAs(buildMe({ displayName: "New Person" }));

    await page.goto("/");

    await expect(page.getByText("Welcome back, New Person")).toBeVisible();
    await expect(quickLinks(page)).toHaveText([
      /Go to dashboard/,
      /Finish setting up your account/,
    ]);
    await expect(
      quickLinks(page).filter({ hasText: "Finish setting up" }),
    ).toHaveAttribute("href", "/onboarding");
  });

  test("a user with many roles sees the top six shortcuts and a link to the rest", async ({
    page,
    api,
    signInAs,
  }) => {
    await signInAs(
      buildMe({
        displayName: "Dana Admin",
        roles: ["admin", "doctor", "clinicadmin", "patient"],
        patient: { id: "patient-9" },
        provider: {
          id: "provider-9",
          clinicId: "clinic-1",
          verificationStatus: "VERIFIED",
        },
        clinicAdminOf: ["clinic-1"],
      }),
    );
    api.on(
      "GET",
      "/api/me/dashboard",
      buildDashboard({
        doctor: {
          todayAppointmentCount: 5,
          weekAppointmentCount: 12,
          distinctPatientCount: 30,
          nextAppointment: null,
          pendingRequestCount: 3,
        },
        clinicAdmin: {
          clinicCount: 1,
          providerCount: 4,
          patientCount: 40,
          pendingProviderVerificationCount: 1,
          todayAppointmentCount: 9,
        },
        admin: {
          clinicCount: 7,
          providerCount: 20,
          patientCount: 300,
          pendingProviderVerificationCount: 2,
          todayAppointmentCount: 50,
        },
        patient: {
          nextAppointment: null,
          upcomingAppointmentCount: 0,
          recentDecisions: [],
        },
      }),
    );

    await page.goto("/");

    await expect(quickLinks(page)).toHaveText([
      /Go to dashboard/,
      /Find a doctor/,
      /Pending requests\s*3/,
      /Join requests\s*1/,
      /Today's schedule\s*5/,
      /My patients\s*30/,
      /Doctor approvals\s*2/,
      /Clinics\s*7/,
      /More on your dashboard.*1 more link for your roles\./,
    ]);
  });
});
