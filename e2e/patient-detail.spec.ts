import type { Locator, Page } from "@playwright/test";
import type { AppointmentListResponse } from "@/lib/api";
import { buildMe, expect, test } from "./fixtures";
import type { MockApi, Reply } from "./mock-api";
import {
  buildAllergyType,
  buildAppointment,
  buildPatientAllergy,
  buildSummary,
  buildVisit,
  paged,
} from "./support/patients";

const NOW = new Date("2026-12-10T03:00:00Z");
const PATIENT_URL = "/patients/patient-1";

const peanuts = buildAllergyType({ id: "allergy-1", name: "Peanuts" });
const latex = buildAllergyType({ id: "allergy-2", name: "Latex" });

const summary = buildSummary({
  allergies: [{ allergyId: "allergy-1", name: "Peanuts", severity: "SEVERE" }],
  nextVisit: buildVisit({
    id: "visit-2",
    appointmentDateTime: "2026-12-12T04:30:00Z",
    status: "CONFIRMED",
    providerName: "Ruwan Dias",
  }),
  counts: {
    total: 5,
    requested: 1,
    confirmed: 1,
    completed: 3,
    cancelled: 0,
    declined: 0,
  },
  recent: [
    buildVisit({
      id: "visit-1",
      appointmentDateTime: "2026-12-01T04:30:00Z",
      providerName: "Nimal Perera",
    }),
  ],
});

function tile(page: Page, label: string): Locator {
  return page
    .locator("dl > *")
    .filter({ has: page.locator("dt", { hasText: label }) })
    .locator("dd");
}

function mockAppointmentSearch(
  api: MockApi,
  seen: boolean,
  appointments: AppointmentListResponse[],
): void {
  api.respond("GET", "/api/appointments/search", (_request, url): Reply => {
    if (url.searchParams.get("PageSize") === "1")
      return { body: paged([], { totalCount: seen ? 1 : 0, pageSize: 1 }) };
    return { body: paged(appointments, { pageSize: 50 }) };
  });
}

function mockAllergyDialog(api: MockApi): void {
  api
    .on("GET", "/api/allergy-severities", ["MILD", "MODERATE", "SEVERE"])
    .on("GET", "/api/patients/:id/allergy-options", paged([peanuts, latex]));
}

test.beforeEach(async ({ page, api }) => {
  await page.clock.install({ time: NOW });
  await page.clock.resume();
  api.on("GET", "/api/patients/:id/summary", summary);
});

test.describe("patient record as an admin", () => {
  test.beforeEach(async ({ signInAs }) => {
    await signInAs(buildMe({ roles: ["admin"] }));
  });

  test("shows the patient header and overview", async ({ page }) => {
    await page.goto(PATIENT_URL);

    await expect(
      page.getByRole("heading", { name: "Ada Silva", level: 1 }),
    ).toBeVisible();
    await expect(page.getByText("36 years · born 1990-04-12")).toBeVisible();
    await expect(
      page.getByRole("link", { name: "+94 77 123 4567" }),
    ).toHaveAttribute("href", "tel:+94 77 123 4567");
    await expect(
      page.getByRole("link", { name: "Book appointment" }),
    ).toHaveAttribute("href", "/appointments?book=1&patientId=patient-1");
    await expect(tile(page, "Total visits")).toHaveText("5");
    await expect(tile(page, "Completed")).toHaveText("3");
    await expect(tile(page, "Upcoming")).toHaveText("2");
    await expect(tile(page, "Cancelled")).toHaveText("0");
    await expect(
      page.getByRole("button", {
        name: "Allergy Peanuts, Severe severity, show details",
      }),
    ).toBeVisible();
    await expect(page.getByText("Nimal Perera")).toBeVisible();
  });

  test("shows a not-found state when the record is missing", async ({
    page,
    api,
  }) => {
    api.fail("GET", "/api/patients/:id/summary", 404, { title: "Not found" });
    await page.goto("/patients/missing");

    await expect(
      page.getByRole("heading", { name: "Patient not found" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Back to patients" }),
    ).toHaveAttribute("href", "/patients");
  });
});

test.describe("patient record times", { tag: "@tz" }, () => {
  test("visits are shown in clinic time whatever the browser zone", async ({
    page,
    api,
    signInAs,
  }) => {
    await signInAs(buildMe({ roles: ["admin"] }));
    mockAppointmentSearch(api, true, [
      buildAppointment({
        id: "appointment-2",
        appointmentDateTime: "2026-12-12T04:30:00Z",
        reasonForVisit: "Blood test review",
        status: "CONFIRMED",
      }),
      buildAppointment({
        id: "appointment-1",
        appointmentDateTime: "2026-12-01T18:45:00Z",
        reasonForVisit: "Late consult",
      }),
    ]);
    await page.goto(PATIENT_URL);

    await expect(page.getByText(/Dec 1, 2026, 10:00\sAM/)).toBeVisible();

    await page.getByRole("tab", { name: "Appointments" }).click();
    await expect(page).toHaveURL(/\?tab=appointments$/);
    const rows = page
      .getByRole("table", { name: "Appointments" })
      .getByRole("row");
    await expect(rows.nth(1)).toContainText(/Dec 12, 2026, 10:00\sAM/);
    await expect(rows.nth(1)).toContainText("Blood test review");
    await expect(rows.nth(2)).toContainText(/Dec 2, 2026, 12:15\sAM/);
    const [list] = api.callsTo("GET", "/api/appointments/search");
    expect(list.search.get("PatientId")).toBe("patient-1");
    expect(list.search.has("ProviderId")).toBe(false);
  });
});

test.describe("patient record as a doctor", () => {
  test.beforeEach(async ({ signInAs }) => {
    await signInAs(
      buildMe({
        roles: ["doctor"],
        provider: {
          id: "provider-1",
          verificationStatus: "VERIFIED",
          clinicId: "clinic-1",
        },
      }),
    );
  });

  test("a doctor who has seen the patient gets a read-only record", async ({
    page,
    api,
  }) => {
    mockAppointmentSearch(api, true, []);
    api.on(
      "GET",
      "/api/patients/:id/allergies/search",
      paged([buildPatientAllergy({ notes: "Carries an EpiPen" })]),
    );
    api.on("GET", "/api/allergy-severities", ["MILD", "MODERATE", "SEVERE"]);
    await page.goto(PATIENT_URL);

    await expect(
      page.getByRole("heading", { name: "Ada Silva", level: 1 }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Book appointment" }),
    ).toHaveCount(0);
    const [check] = api.callsTo("GET", "/api/appointments/search");
    expect(Object.fromEntries(check.search)).toMatchObject({
      PatientId: "patient-1",
      ProviderId: "provider-1",
      PageSize: "1",
    });

    await page.getByRole("tab", { name: "Appointments" }).click();
    await expect(
      page.getByRole("heading", { name: "No appointments yet" }),
    ).toBeVisible();
    const scoped = api
      .callsTo("GET", "/api/appointments/search")
      .find((call) => call.search.get("PageSize") === "50");
    expect(scoped?.search.get("ProviderId")).toBe("provider-1");

    await page.getByRole("tab", { name: "Allergies" }).click();
    await expect(
      page.getByText("You can see this record but not change it."),
    ).toBeVisible();
    await page.getByRole("button", { name: "View allergy record" }).click();
    const dialog = page.getByRole("dialog", { name: "Allergies — Ada Silva" });
    await expect(dialog).toContainText("Read only.");
    await expect(
      dialog.getByRole("row").filter({ hasText: "Peanuts" }),
    ).toContainText("Carries an EpiPen");
    await expect(
      dialog.getByRole("button", { name: "Add allergy" }),
    ).toHaveCount(0);
    await expect(
      dialog.getByRole("button", { name: "Edit Peanuts" }),
    ).toHaveCount(0);
    expect(api.callsTo("GET", "/api/patients/:id/allergy-options")).toEqual([]);
  });

  test("a doctor who has not seen the patient cannot open the record", async ({
    page,
    api,
  }) => {
    mockAppointmentSearch(api, false, []);
    await page.goto(PATIENT_URL);

    await expect(
      page
        .getByRole("alert")
        .filter({ hasText: "You cannot open this record" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Back to patients" }),
    ).toBeVisible();
    expect(api.callsTo("GET", "/api/patients/:id/summary")).toEqual([]);
  });
});

test.describe("patient managing their own record", () => {
  test.beforeEach(async ({ api, signInAs }) => {
    await signInAs(
      buildMe({ roles: ["patient"], patient: { id: "patient-1" } }),
    );
    mockAllergyDialog(api);
  });

  test("validates and adds an allergy", async ({ page, api }) => {
    api
      .on("GET", "/api/patients/:id/allergies/search", paged([]))
      .on("POST", "/api/patients/:id/allergies", undefined);
    await page.goto(`${PATIENT_URL}?tab=allergies`);

    await expect(
      page.getByRole("link", { name: "Book appointment" }),
    ).toHaveCount(0);
    await page.getByRole("button", { name: "Manage allergies" }).click();
    const dialog = page.getByRole("dialog", { name: "Allergies — Ada Silva" });
    await expect(dialog.getByText("No allergies recorded.")).toBeVisible();

    await dialog.getByRole("button", { name: "Add allergy" }).click();
    await expect(dialog.getByText("Allergy is required")).toBeVisible();
    await expect(dialog.getByText("Severity is required")).toBeVisible();

    await dialog
      .getByRole("combobox", { name: "Allergy", exact: true })
      .click();
    await page.getByRole("option", { name: "Latex" }).click();
    await dialog.getByRole("combobox", { name: "Severity" }).click();
    await page.getByRole("option", { name: "Moderate" }).click();
    await dialog.getByLabel("Notes").fill("  Rash on contact  ");
    api.on(
      "GET",
      "/api/patients/:id/allergies/search",
      paged([
        buildPatientAllergy({
          allergyId: "allergy-2",
          name: "Latex",
          severity: "MODERATE",
          notes: "Rash on contact",
        }),
      ]),
    );
    await dialog.getByRole("button", { name: "Add allergy" }).click();

    await expect(
      dialog.getByRole("row").filter({ hasText: "Latex" }),
    ).toContainText("Moderate");
    await expect(dialog.getByLabel("Notes")).toHaveValue("");
    const [request] = api.callsTo("POST", "/api/patients/:id/allergies");
    expect(request.path).toBe("/api/patients/patient-1/allergies");
    expect(request.body).toEqual({
      allergyId: "allergy-2",
      severity: "MODERATE",
      notes: "Rash on contact",
    });
  });

  test("reports a failed allergy save", async ({ page, api }) => {
    api
      .on("GET", "/api/patients/:id/allergies/search", paged([]))
      .fail("POST", "/api/patients/:id/allergies", 409, {
        title: "Allergy already recorded",
      });
    await page.goto(`${PATIENT_URL}?tab=allergies`);
    await page.getByRole("button", { name: "Manage allergies" }).click();
    const dialog = page.getByRole("dialog", { name: "Allergies — Ada Silva" });

    await dialog
      .getByRole("combobox", { name: "Allergy", exact: true })
      .click();
    await page.getByRole("option", { name: "Peanuts" }).click();
    await dialog.getByRole("combobox", { name: "Severity" }).click();
    await page.getByRole("option", { name: "Severe" }).click();
    await dialog.getByRole("button", { name: "Add allergy" }).click();

    await expect(
      page.getByText("Could not add allergy: Allergy already recorded"),
    ).toBeVisible();
    await expect(
      dialog.getByRole("combobox", { name: "Allergy", exact: true }),
    ).toHaveText("Peanuts");
  });

  test("removes an allergy after confirmation", async ({ page, api }) => {
    api
      .on(
        "GET",
        "/api/patients/:id/allergies/search",
        paged([buildPatientAllergy()]),
      )
      .on("DELETE", "/api/patients/:id/allergies/:allergyId", undefined);
    await page.goto(`${PATIENT_URL}?tab=allergies`);
    await page.getByRole("button", { name: "Manage allergies" }).click();
    const dialog = page.getByRole("dialog", { name: "Allergies — Ada Silva" });

    await dialog.getByRole("button", { name: "Delete Peanuts" }).click();
    const confirm = page.getByRole("alertdialog", { name: "Remove allergy?" });
    await expect(confirm).toContainText(
      '"Peanuts" will be removed from this patient\'s record.',
    );
    api.on("GET", "/api/patients/:id/allergies/search", paged([]));
    await confirm.getByRole("button", { name: "Delete" }).click();

    await expect(dialog.getByText("No allergies recorded.")).toBeVisible();
    const [request] = api.callsTo(
      "DELETE",
      "/api/patients/:id/allergies/:allergyId",
    );
    expect(request.path).toBe("/api/patients/patient-1/allergies/allergy-1");
  });
});
