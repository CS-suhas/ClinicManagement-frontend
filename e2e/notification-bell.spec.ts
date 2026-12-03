import type { Locator, Page } from "@playwright/test";
import { buildMe, expect, test } from "./fixtures";
import type { MockApi } from "./mock-api";
import {
  buildDashboard,
  mockEmptyPages,
  provider,
  USERS,
} from "./support/shell";

const NOW = new Date("2026-12-10T08:00:00Z");
const SEEN_KEY = "medipulse:notifications-seen";

const ADMIN_SECTION = {
  clinicCount: 1,
  providerCount: 4,
  patientCount: 12,
  pendingProviderVerificationCount: 3,
  todayAppointmentCount: 0,
};

function bell(page: Page): Locator {
  return page.getByRole("button", { name: /^Notifications/ });
}

function panel(page: Page): Locator {
  return page.getByRole("dialog");
}

function mockDashboard(
  api: MockApi,
  dashboard: Parameters<typeof buildDashboard>[0],
): void {
  api.on("GET", "/api/me/dashboard", buildDashboard(dashboard));
}

async function seed(page: Page, seen: string[]): Promise<void> {
  await page.addInitScript(
    ([key, value]) => window.localStorage.setItem(key, value),
    [SEEN_KEY, JSON.stringify(seen)] as const,
  );
}

test.beforeEach(async ({ page, api }) => {
  await page.clock.install({ time: NOW });
  await page.clock.resume();
  mockEmptyPages(api);
});

test("says everything is caught up when there is nothing to report", async ({
  page,
  signInAs,
}) => {
  await signInAs(USERS.patient);
  await page.goto("/dashboard");

  await expect(bell(page)).toHaveAccessibleName("Notifications");
  await bell(page).click();

  await expect(panel(page)).toContainText("You are all caught up.");
  await expect(
    panel(page).getByRole("button", { name: "Mark all read" }),
  ).toHaveCount(0);
});

test("counts and lists what each role needs to act on", async ({
  page,
  api,
  signInAs,
}) => {
  await signInAs(
    buildMe({
      roles: ["admin", "clinicadmin", "doctor"],
      clinicAdminOf: ["clinic-1"],
      provider: {
        id: provider.id,
        clinicId: provider.clinicId,
        verificationStatus: "VERIFIED",
      },
    }),
  );
  mockDashboard(api, {
    admin: ADMIN_SECTION,
    clinicAdmin: { ...ADMIN_SECTION, pendingProviderVerificationCount: 1 },
    doctor: {
      todayAppointmentCount: 0,
      weekAppointmentCount: 0,
      distinctPatientCount: 0,
      nextAppointment: null,
      pendingRequestCount: 2,
    },
  });
  await page.goto("/dashboard");

  await expect(bell(page)).toHaveAccessibleName("Notifications, 3 unread");
  await bell(page).click();

  const links = panel(page).getByRole("link");
  await expect(links).toHaveText([
    "3 doctor applications are waiting for approval",
    "1 doctor join request is to review",
    "2 appointment requests are to answer",
  ]);
  await expect(links.nth(0)).toHaveAttribute("href", "/approvals");
  await expect(links.nth(1)).toHaveAttribute("href", "/clinic-doctors");
  await expect(links.nth(2)).toHaveAttribute(
    "href",
    "/appointments?status=REQUESTED",
  );
});

test("shows a patient's recent decisions with how long ago they happened", async ({
  page,
  api,
  signInAs,
}) => {
  await signInAs(USERS.patient);
  mockDashboard(api, {
    patient: {
      nextAppointment: null,
      upcomingAppointmentCount: 0,
      recentDecisions: [
        {
          appointmentId: "appointment-1",
          status: "CONFIRMED",
          decidedAtUtc: "2026-12-10T06:00:00Z",
          providerName: "Dr Nimal Perera",
        },
        {
          appointmentId: "appointment-2",
          status: "DECLINED",
          decidedAtUtc: "2026-12-07T08:00:00Z",
          providerName: "Dr Kamala Fernando",
        },
      ],
    },
  });
  await page.goto("/dashboard");

  await expect(bell(page)).toHaveAccessibleName("Notifications, 2 unread");
  await bell(page).click();

  const links = panel(page).getByRole("link");
  await expect(links.nth(0)).toHaveText(
    /Dr Nimal Perera accepted your appointment request\s*2 hours ago/,
  );
  await expect(links.nth(1)).toHaveText(
    /Dr Kamala Fernando rejected your appointment request\s*3 days ago/,
  );
});

test("mark all read clears the count and survives a reload", async ({
  page,
  api,
  signInAs,
}) => {
  await signInAs(USERS.admin);
  mockDashboard(api, { admin: ADMIN_SECTION });
  await page.goto("/dashboard");

  await bell(page).click();
  await panel(page).getByRole("button", { name: "Mark all read" }).click();

  await expect(bell(page)).toHaveAccessibleName("Notifications");
  await expect(
    panel(page).getByRole("button", { name: "Mark all read" }),
  ).toHaveCount(0);
  await expect(panel(page).getByRole("link")).toHaveText(
    "3 doctor applications are waiting for approval",
  );

  await page.reload();
  await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
  await expect(bell(page)).toHaveAccessibleName("Notifications");
  expect(api.callsTo("GET", "/api/me/dashboard").length).toBeGreaterThan(1);
});

test("a changed count is unread again", async ({ page, api, signInAs }) => {
  await seed(page, ["approvals:3"]);
  await signInAs(USERS.admin);
  mockDashboard(api, {
    admin: { ...ADMIN_SECTION, pendingProviderVerificationCount: 4 },
  });
  await page.goto("/dashboard");

  await expect(bell(page)).toHaveAccessibleName("Notifications, 1 unread");
});

test("opening a notification goes to its page and closes the panel", async ({
  page,
  api,
  signInAs,
}) => {
  await signInAs(USERS.admin);
  mockDashboard(api, { admin: ADMIN_SECTION });
  await page.goto("/dashboard");

  await bell(page).click();
  await panel(page)
    .getByRole("link", {
      name: "3 doctor applications are waiting for approval",
    })
    .click();

  await expect(page).toHaveURL("/approvals");
  await expect(
    page.getByRole("heading", { level: 1, name: "Doctor approvals" }),
  ).toBeVisible();
  await expect(panel(page)).toBeHidden();
});
