import type { Locator, Page } from "@playwright/test";
import {
  buildClinic,
  buildMe,
  buildProvider,
  buildSettings,
  expect,
  test,
} from "./fixtures";
import type { Reply } from "./mock-api";
import { buildClinicSummary, buildDirectory } from "./support/directory";

const nimal = buildProvider();
const ravi = buildProvider({
  id: "provider-3",
  firstName: "Ravi",
  lastName: "Kumar",
  specialty: "Dermatology",
});

const patientUser = buildMe({
  roles: ["patient"],
  displayName: "Ada Silva",
  patient: { id: "patient-1" },
});

function stat(page: Page, label: string): Locator {
  return page
    .getByRole("term")
    .filter({ hasText: label })
    .locator("xpath=following-sibling::dd");
}

test.describe("clinic detail page", () => {
  test("a patient sees the clinic, its specialties and its doctors", async ({
    page,
    api,
    signInAs,
  }) => {
    await signInAs(patientUser);
    api.on(
      "GET",
      "/api/clinics/:id/summary",
      buildClinicSummary({
        providerCount: 2,
        topSpecialties: ["General Practice", "Dermatology"],
        providers: [nimal, ravi],
      }),
    );

    await page.goto("/clinics/clinic-1");

    await expect(
      page.getByRole("heading", { level: 1, name: "Central Clinic" }),
    ).toBeVisible();
    await expect(page.getByText("12 Main Street, Colombo")).toBeVisible();
    await expect(
      page.getByRole("link", { name: "+94 11 234 5678" }),
    ).toHaveAttribute("href", "tel:+94 11 234 5678");
    await expect(
      page.getByRole("link", { name: "Open in Maps" }),
    ).toHaveAttribute(
      "href",
      "https://www.google.com/maps/search/?api=1&query=12%20Main%20Street%2C%20Colombo",
    );
    await expect(page.getByText("Dermatology", { exact: true })).toBeVisible();
    await expect(stat(page, "Verified doctors")).toHaveText("2");
    await expect(stat(page, "Appointments today")).toHaveText("—");

    const doctors = page.getByRole("region", { name: "Doctors", exact: true });
    await expect(doctors.getByRole("listitem")).toHaveCount(2);
    await expect(
      doctors.getByRole("button", { name: "Nimal Perera, show details" }),
    ).toContainText("Dr. N. Perera · General Practice");
    await expect(
      doctors.getByRole("button", { name: "Ravi Kumar, show details" }),
    ).toBeVisible();
    await expect(
      doctors.getByRole("link", { name: "See all doctors here" }),
    ).toHaveAttribute("href", "/doctors?clinicId=clinic-1");
    expect(api.callsTo("GET", "/api/clinics/clinic-1/summary")).toHaveLength(1);
  });

  test("today's appointment count is shown to the clinic's own admin", async ({
    page,
    api,
    signInAs,
  }) => {
    await signInAs(
      buildMe({ roles: ["clinicadmin"], clinicAdminOf: ["clinic-1"] }),
    );
    api.on("GET", "/api/clinics/:id/summary", buildClinicSummary());

    await page.goto("/clinics/clinic-1");

    await expect(stat(page, "Appointments today")).toHaveText("4");
  });

  test("an admin of another clinic does not see today's count", async ({
    page,
    api,
    signInAs,
  }) => {
    await signInAs(
      buildMe({ roles: ["clinicadmin"], clinicAdminOf: ["clinic-9"] }),
    );
    api.on("GET", "/api/clinics/:id/summary", buildClinicSummary());

    await page.goto("/clinics/clinic-1");

    await expect(stat(page, "Verified doctors")).toHaveText("1");
    await expect(stat(page, "Appointments today")).toHaveText("—");
  });

  test("a clinic without doctors or contact details says so", async ({
    page,
    api,
    signInAs,
  }) => {
    await signInAs(patientUser);
    api.on(
      "GET",
      "/api/clinics/:id/summary",
      buildClinicSummary({
        clinic: {
          id: "clinic-1",
          name: "Central Clinic",
          address: null,
          phoneNumber: null,
        },
        providerCount: 0,
        topSpecialties: [],
        providers: [],
      }),
    );

    await page.goto("/clinics/clinic-1");

    await expect(page.getByText("No address on record")).toBeVisible();
    await expect(page.getByRole("link", { name: "Open in Maps" })).toHaveCount(
      0,
    );
    await expect(stat(page, "Verified doctors")).toHaveText("0");
    await expect(
      page.getByRole("heading", { name: "No doctors yet" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "See all doctors here" }),
    ).toHaveCount(0);
  });

  test("an unknown clinic shows a not-found message", async ({
    page,
    api,
    signInAs,
  }) => {
    await signInAs(patientUser);
    api.fail("GET", "/api/clinics/:id/summary", 404, { title: "Not found" });

    await page.goto("/clinics/missing");

    await expect(
      page.getByRole("heading", { name: "Clinic not found" }),
    ).toBeVisible();
    await expect(
      page.getByRole("main").getByRole("link", { name: "Go to dashboard" }),
    ).toHaveAttribute("href", "/dashboard");
  });

  test("a failed load shows the error and recovers on retry", async ({
    page,
    api,
    signInAs,
  }) => {
    await signInAs(patientUser);
    let failures = 1;
    api.respond("GET", "/api/clinics/:id/summary", (): Reply => {
      if (failures-- > 0)
        return {
          status: 422,
          body: { detail: "Clinic summary is unavailable" },
        };
      return { body: buildClinicSummary() };
    });

    await page.goto("/clinics/clinic-1");

    const alert = page
      .getByRole("alert")
      .filter({ hasText: "Clinic summary is unavailable" });
    await expect(alert).toBeVisible();
    await alert.getByRole("button", { name: "Retry" }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Central Clinic" }),
    ).toBeVisible();
  });

  test("see all doctors opens the directory filtered to the clinic", async ({
    page,
    api,
    signInAs,
  }) => {
    await signInAs(patientUser);
    api
      .on("GET", "/api/clinics/:id/summary", buildClinicSummary())
      .on("GET", "/api/clinics", [buildClinic()])
      .on("GET", "/api/providers/directory", buildDirectory([nimal]))
      .on("GET", "/api/appointment-settings", buildSettings());

    await page.goto("/clinics/clinic-1");
    await page.getByRole("link", { name: "See all doctors here" }).click();

    await expect(page).toHaveURL(/\/doctors\?clinicId=clinic-1$/);
    await expect(page.getByText("Doctors at Central Clinic.")).toBeVisible();
    const [search] = api.callsTo("GET", "/api/providers/directory");
    expect(search.search.get("clinicId")).toBe("clinic-1");
  });
});
