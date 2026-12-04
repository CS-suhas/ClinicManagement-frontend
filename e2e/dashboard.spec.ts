import type { Locator, Page } from "@playwright/test";
import { buildMe, expect, test } from "./fixtures";
import type { Reply } from "./mock-api";
import {
  buildAdminSection,
  buildAppointment,
  buildClinicAdminSection,
  buildDashboard,
  buildDecision,
  buildDoctorSection,
  buildPatientSection,
} from "./support/account";

const NOW = new Date("2026-12-10T03:00:00Z");

function card(page: Page, section: string, title: string): Locator {
  return page
    .getByRole("region", { name: section, exact: true })
    .getByRole("link", { name: new RegExp(`^${title}`) });
}

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: NOW });
  await page.clock.resume();
});

test.describe("dashboard", () => {
  test("an admin sees network totals that link to each list", async ({
    page,
    api,
    signInAs,
  }) => {
    await signInAs(buildMe({ roles: ["admin"], displayName: "Ada Admin" }));
    api.on(
      "GET",
      "/api/me/dashboard",
      buildDashboard({ admin: buildAdminSection() }),
    );

    await page.goto("/dashboard");

    await expect(page.getByText("Welcome back, Ada Admin.")).toBeVisible();
    const expected = [
      ["Doctor approvals", "/approvals", "3"],
      ["Clinics", "/clinics", "4"],
      ["Doctors", "/providers", "12"],
      ["Patients", "/patients", "230"],
      ["Today's appointments", "/appointments", "17"],
    ] as const;
    for (const [title, href, count] of expected) {
      const link = card(page, "Admin", title);
      await expect(link).toHaveAttribute("href", href);
      await expect(link).toContainText(count);
    }
    await expect(
      page.getByRole("navigation", { name: "Main" }).getByRole("link", {
        name: "Approvals 3 pending",
      }),
    ).toBeVisible();
    await expect(page.getByRole("main").getByRole("region")).toHaveCount(1);
  });

  test("a clinic admin sees join requests and the clinic schedule", async ({
    page,
    api,
    signInAs,
  }) => {
    await signInAs(
      buildMe({ roles: ["clinicadmin"], clinicAdminOf: ["clinic-1"] }),
    );
    api.on(
      "GET",
      "/api/me/dashboard",
      buildDashboard({ clinicAdmin: buildClinicAdminSection() }),
    );

    await page.goto("/dashboard");

    const expected = [
      ["Join requests", "/clinic-doctors", "2"],
      ["Clinic doctors", "/clinic-doctors", "6"],
      ["Clinic schedule", "/appointments", "9"],
    ] as const;
    for (const [title, href, count] of expected) {
      const link = card(page, "Clinic admin", title);
      await expect(link).toHaveAttribute("href", href);
      await expect(link).toContainText(count);
    }
    await expect(
      page.getByRole("navigation", { name: "Main" }).getByRole("link", {
        name: "Clinic doctors 2 pending",
      }),
    ).toBeVisible();
  });

  test("a failed load can be retried", async ({ page, api, signInAs }) => {
    await signInAs(buildMe({ roles: ["admin"] }));
    let healthy = false;
    api.respond(
      "GET",
      "/api/me/dashboard",
      (): Reply =>
        healthy
          ? { body: buildDashboard({ admin: buildAdminSection() }) }
          : { status: 503, body: { title: "Dashboard is unavailable" } },
    );

    await page.goto("/dashboard");

    const alert = page.getByRole("main").getByRole("alert");
    await expect(alert).toContainText("Dashboard is unavailable");
    healthy = true;
    await alert.getByRole("button", { name: "Retry" }).click();

    await expect(card(page, "Admin", "Clinics")).toContainText("4");
    await expect(alert).toBeHidden();
  });

  test("a patient with a pending doctor application sees both sections", async ({
    page,
    api,
    signInAs,
  }) => {
    await signInAs(
      buildMe({
        roles: ["patient"],
        patient: { id: "patient-1" },
        provider: {
          id: "provider-1",
          clinicId: "clinic-1",
          verificationStatus: "PENDING",
        },
      }),
    );
    api.on(
      "GET",
      "/api/me/dashboard",
      buildDashboard({ patient: buildPatientSection() }),
    );

    await page.goto("/dashboard");

    await expect(card(page, "Patient", "Book appointment")).toHaveAttribute(
      "href",
      "/appointments?book=1",
    );
    const patient = page.getByRole("region", { name: "Patient", exact: true });
    await expect(patient.getByText("No upcoming visits.")).toBeVisible();
    await expect(
      patient.getByRole("link", { name: "Find a doctor" }),
    ).toHaveAttribute("href", "/doctors");
    await expect(
      card(page, "Doctor application", "Approval status"),
    ).toHaveAttribute("href", "/onboarding");
  });
});

test.describe("dashboard times", { tag: "@tz" }, () => {
  test("a doctor sees their workload and next visit in clinic time", async ({
    page,
    api,
    signInAs,
  }) => {
    await signInAs(
      buildMe({
        roles: ["doctor"],
        provider: {
          id: "provider-1",
          clinicId: "clinic-1",
          verificationStatus: "VERIFIED",
        },
      }),
    );
    api.on(
      "GET",
      "/api/me/dashboard",
      buildDashboard({
        doctor: buildDoctorSection({
          nextAppointment: buildAppointment({
            appointmentDateTime: "2026-12-10T05:00:00Z",
            patientName: "Ada Silva",
          }),
        }),
      }),
    );

    await page.goto("/dashboard");

    const expected = [
      ["Pending requests", "/appointments?status=REQUESTED", "2"],
      ["Today's schedule", "/appointments", "5"],
      ["This week", "/appointments", "21"],
      ["My patients", "/patients", "64"],
    ] as const;
    for (const [title, href, count] of expected) {
      const link = card(page, "Doctor", title);
      await expect(link).toHaveAttribute("href", href);
      await expect(link).toContainText(count);
    }
    await expect(card(page, "Doctor", "My clinic")).toHaveAttribute(
      "href",
      "/my-clinic",
    );
    const doctor = page.getByRole("region", { name: "Doctor", exact: true });
    await expect(doctor.getByText("Ada Silva")).toBeVisible();
    await expect(doctor.getByText("Accepted")).toBeVisible();
    const when = doctor.getByText("in 2 hours");
    await expect(when).toBeVisible();
    await expect(when).toHaveAttribute("title", /^Dec 10, 2026, 10:30\sAM$/);
  });

  test("a patient sees their next visit and recent decisions in clinic time", async ({
    page,
    api,
    signInAs,
  }) => {
    await signInAs(
      buildMe({ roles: ["patient"], patient: { id: "patient-1" } }),
    );
    api.on(
      "GET",
      "/api/me/dashboard",
      buildDashboard({
        patient: buildPatientSection({
          upcomingAppointmentCount: 3,
          nextAppointment: buildAppointment({
            appointmentDateTime: "2026-12-12T04:30:00Z",
            providerName: "Nimal Perera",
            status: "REQUESTED",
          }),
          recentDecisions: [buildDecision()],
        }),
      }),
    );

    await page.goto("/dashboard");

    const myAppointments = card(page, "Patient", "My appointments");
    await expect(myAppointments).toHaveAttribute("href", "/appointments");
    await expect(myAppointments).toContainText("3");
    const patient = page.getByRole("region", { name: "Patient", exact: true });
    const when = patient.getByText("in 2 days");
    await expect(when).toBeVisible();
    await expect(when).toHaveAttribute("title", /^Dec 12, 2026, 10:00\sAM$/);
    await expect(
      patient.getByRole("button", { name: "Nimal Perera, show details" }),
    ).toBeVisible();

    const decision = patient
      .getByRole("listitem")
      .filter({ hasText: "Kamala Fernando" });
    await expect(decision).toContainText("Rejected");
    await expect(decision).toContainText(/Wed 8:30\sAM/);
  });
});
