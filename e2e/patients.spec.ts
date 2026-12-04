import type { Page } from "@playwright/test";
import type { PatientListItemResponse } from "@/lib/api";
import { buildMe, expect, test } from "./fixtures";
import type { MockApi, Reply } from "./mock-api";
import {
  buildAppointment,
  buildPatientAllergy,
  buildPatientListItem,
  buildRosterItem,
  notifications,
  paged,
} from "./support/patients";

const NOW = new Date("2026-12-10T03:00:00Z");

const ada = buildPatientListItem({
  allergyCount: 2,
  highestSeverity: "SEVERE",
});
const ben = buildPatientListItem({
  id: "patient-2",
  firstName: "Ben",
  lastName: "Fernando",
  dateOfBirth: "1985-01-30",
  phoneNumber: "+94 71 555 0000",
  email: "ben@example.com",
});

const adaVisit = buildAppointment({
  appointmentDateTime: "2026-12-01T04:30:00Z",
  reasonForVisit: "Annual check-up",
});

function mockPatientSearch(
  api: MockApi,
  results: (search: string) => PatientListItemResponse[],
): void {
  api.respond("GET", "/api/patients/search", (_request, url): Reply => {
    const items = results(url.searchParams.get("Search") ?? "");
    return { body: paged(items) };
  });
}

function mockVisits(api: MockApi, patientAppointmentCount = 0): void {
  api.respond("GET", "/api/appointments/search", (_request, url): Reply => {
    if (url.searchParams.has("PatientId"))
      return {
        body: paged([], {
          totalCount: patientAppointmentCount,
          pageSize: 1,
        }),
      };
    return { body: paged([adaVisit], { pageSize: 200 }) };
  });
}

function patientRow(page: Page, name: string): ReturnType<Page["getByRole"]> {
  return page.getByRole("row").filter({ hasText: name });
}

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: NOW });
  await page.clock.resume();
});

test.describe("admin patient roster", () => {
  test.beforeEach(async ({ api, signInAs }) => {
    await signInAs(buildMe({ roles: ["admin"] }));
    mockPatientSearch(api, () => [ada, ben]);
    mockVisits(api);
  });

  test("lists patients with age, allergies, provider and last visit reason", async ({
    page,
  }) => {
    await page.goto("/patients");

    await expect(
      page.getByRole("heading", { name: "Patients", level: 1 }),
    ).toBeVisible();
    const adaRow = patientRow(page, "Ada Silva");
    await expect(adaRow.getByText("36 Y")).toBeVisible();
    await expect(
      adaRow.getByRole("button", {
        name: "Allergies for Ada Silva, show details",
      }),
    ).toContainText("2 allergies");
    await expect(adaRow.getByText("Nimal Perera")).toBeVisible();
    await expect(adaRow.getByText("Annual check-up")).toBeVisible();
    const benRow = patientRow(page, "Ben Fernando");
    await expect(benRow.getByText("41 Y")).toBeVisible();
    await expect(benRow.getByText("None")).toBeVisible();
    await expect(page.getByText("1–2 of 2")).toBeVisible();
  });

  test("adds a patient and refreshes the list", async ({ page, api }) => {
    api.on("POST", "/api/patients", { id: "patient-3" });
    await page.goto("/patients");
    await expect(patientRow(page, "Ada Silva")).toBeVisible();

    await page.getByRole("button", { name: "Add Patient" }).click();
    const dialog = page.getByRole("dialog", { name: "New patient" });
    await dialog.getByLabel("First name").fill("Chamari");
    await dialog.getByLabel("Last name").fill("Atapattu");
    await dialog.getByLabel("Date of birth").fill("1995-06-20");
    await dialog.getByLabel("Email").fill("chamari@example.com");
    await dialog.getByLabel("Phone number").fill("+94 70 111 2222");
    const created = buildPatientListItem({
      id: "patient-3",
      firstName: "Chamari",
      lastName: "Atapattu",
      dateOfBirth: "1995-06-20",
      email: "chamari@example.com",
      phoneNumber: "+94 70 111 2222",
    });
    mockPatientSearch(api, () => [ada, ben, created]);
    await dialog.getByRole("button", { name: "Create patient" }).click();

    await expect(dialog).toBeHidden();
    await expect(notifications(page).getByText("Patient added")).toBeVisible();
    await expect(patientRow(page, "Chamari Atapattu")).toBeVisible();
    const [request] = api.callsTo("POST", "/api/patients");
    expect(request.body).toEqual({
      id: expect.any(String),
      firstName: "Chamari",
      lastName: "Atapattu",
      dateOfBirth: "1995-06-20",
      email: "chamari@example.com",
      phoneNumber: "+94 70 111 2222",
    });
  });

  test("validates the patient form before sending it", async ({
    page,
    api,
  }) => {
    await page.goto("/patients");
    await page.getByRole("button", { name: "Add Patient" }).click();
    const dialog = page.getByRole("dialog", { name: "New patient" });

    await dialog.getByRole("button", { name: "Create patient" }).click();
    await expect(dialog.getByText("First name is required")).toBeVisible();
    await expect(dialog.getByText("Last name is required")).toBeVisible();
    await expect(dialog.getByText("Date of birth is required")).toBeVisible();
    await expect(dialog.getByText("Email is required")).toBeVisible();
    await expect(dialog.getByText("Phone number is required")).toBeVisible();

    await dialog.getByLabel("First name").fill("Chamari");
    await dialog.getByLabel("Last name").fill("Atapattu");
    await dialog.getByLabel("Date of birth").fill("2026-12-11");
    await dialog.getByLabel("Email").fill("not-an-email");
    await dialog.getByLabel("Phone number").fill("call me");
    await dialog.getByRole("button", { name: "Create patient" }).click();

    await expect(
      dialog.getByText("Date of birth cannot be in the future"),
    ).toBeVisible();
    await expect(dialog.getByText("Invalid email")).toBeVisible();
    await expect(dialog.getByText("Invalid phone number")).toBeVisible();
    expect(api.callsTo("POST", "/api/patients")).toEqual([]);
  });

  test("shows server field errors on the matching input", async ({
    page,
    api,
  }) => {
    api.fail("POST", "/api/patients", 400, {
      title: "One or more validation errors occurred.",
      errors: { Email: ["Email is already registered"] },
    });
    await page.goto("/patients");
    await page.getByRole("button", { name: "Add Patient" }).click();
    const dialog = page.getByRole("dialog", { name: "New patient" });
    await dialog.getByLabel("First name").fill("Chamari");
    await dialog.getByLabel("Last name").fill("Atapattu");
    await dialog.getByLabel("Date of birth").fill("1995-06-20");
    await dialog.getByLabel("Email").fill("ada@example.com");
    await dialog.getByLabel("Phone number").fill("+94 70 111 2222");
    await dialog.getByRole("button", { name: "Create patient" }).click();

    await expect(dialog.getByRole("alert")).toHaveText(
      "Email is already registered",
    );
    await expect(dialog.getByLabel("Email")).toHaveValue("ada@example.com");
    await expect(dialog).toBeVisible();
  });

  test("edits a patient from the row menu", async ({ page, api }) => {
    api.on("PUT", "/api/patients/:id", undefined);
    await page.goto("/patients");

    await page.getByRole("button", { name: "Actions for Ada Silva" }).click();
    await page.getByRole("menuitem", { name: "Edit" }).click();
    const dialog = page.getByRole("dialog", { name: "Edit patient" });
    await expect(dialog.getByLabel("First name")).toHaveValue("Ada");
    await expect(dialog.getByLabel("Date of birth")).toHaveValue("1990-04-12");
    await dialog.getByLabel("Phone number").fill("+94 77 999 8888");
    await dialog.getByRole("button", { name: "Save changes" }).click();

    await expect(dialog).toBeHidden();
    await expect(notifications(page).getByText("Patient saved")).toBeVisible();
    const [request] = api.callsTo("PUT", "/api/patients/patient-1");
    expect(request.body).toEqual({
      id: "patient-1",
      firstName: "Ada",
      lastName: "Silva",
      dateOfBirth: "1990-04-12",
      email: "ada@example.com",
      phoneNumber: "+94 77 999 8888",
    });
  });

  test("deletes a patient together with their allergy records", async ({
    page,
    api,
  }) => {
    api
      .on("GET", "/api/patients/:id/allergies", [
        buildPatientAllergy({ allergyId: "allergy-1" }),
        buildPatientAllergy({
          id: "patient-allergy-2",
          allergyId: "allergy-2",
          name: "Latex",
        }),
      ])
      .on("DELETE", "/api/patients/:id/allergies/:allergyId", undefined)
      .on("DELETE", "/api/patients/:id", undefined);
    await page.goto("/patients");

    await page.getByRole("button", { name: "Actions for Ada Silva" }).click();
    await page.getByRole("menuitem", { name: "Delete" }).click();
    const confirm = page.getByRole("alertdialog", { name: "Delete patient?" });
    await expect(confirm).toContainText(
      '"Ada Silva" and their allergy records will be permanently removed.',
    );
    mockPatientSearch(api, () => [ben]);
    await confirm.getByRole("button", { name: "Delete" }).click();

    await expect(
      notifications(page).getByText("Patient deleted"),
    ).toBeVisible();
    await expect(patientRow(page, "Ada Silva")).toHaveCount(0);
    expect(
      api
        .callsTo("DELETE", "/api/patients/:id/allergies/:allergyId")
        .map((call) => call.path)
        .sort(),
    ).toEqual([
      "/api/patients/patient-1/allergies/allergy-1",
      "/api/patients/patient-1/allergies/allergy-2",
    ]);
    expect(
      api.callsTo("DELETE", "/api/patients/patient-1").map((c) => c.path),
    ).toEqual(["/api/patients/patient-1"]);
  });

  test("refuses to delete a patient who has appointments", async ({
    page,
    api,
  }) => {
    mockVisits(api, 2);
    await page.goto("/patients");

    await page.getByRole("button", { name: "Actions for Ada Silva" }).click();
    await page.getByRole("menuitem", { name: "Delete" }).click();
    await page
      .getByRole("alertdialog", { name: "Delete patient?" })
      .getByRole("button", { name: "Delete" })
      .click();

    await expect(
      notifications(page).getByText(
        "Could not delete patient: Cannot delete: patient has 2 appointment(s).",
      ),
    ).toBeVisible();
    await expect(patientRow(page, "Ada Silva")).toBeVisible();
    expect(api.callsTo("DELETE", "/api/patients/:id")).toEqual([]);
  });

  test("searches patients and offers to clear a search with no matches", async ({
    page,
    api,
  }) => {
    mockPatientSearch(api, (search) =>
      search === ""
        ? [ada, ben]
        : [ada, ben].filter((p) =>
            `${p.firstName} ${p.lastName}`
              .toLowerCase()
              .includes(search.toLowerCase()),
          ),
    );
    await page.goto("/patients");
    const search = page.getByRole("textbox", { name: "Search patients…" });

    await search.fill("ben");
    await expect(patientRow(page, "Ada Silva")).toHaveCount(0);
    await expect(patientRow(page, "Ben Fernando")).toBeVisible();
    const searched = api
      .callsTo("GET", "/api/patients/search")
      .map((call) => call.search.get("Search"));
    expect(searched).toContain("ben");

    await search.fill("zzz");
    await expect(
      page.getByRole("heading", { name: "No patients match" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Clear filters" }).click();
    await expect(search).toHaveValue("");
    await expect(patientRow(page, "Ada Silva")).toBeVisible();
  });

  test("pages through a long patient list", async ({ page, api }) => {
    api.respond("GET", "/api/patients/search", (_request, url): Reply => {
      const pageNumber = Number(url.searchParams.get("Page"));
      const patient =
        pageNumber === 2
          ? buildPatientListItem({ id: "patient-21", firstName: "Page Two" })
          : ada;
      return {
        body: paged([patient], { totalCount: 45, page: pageNumber }),
      };
    });
    await page.goto("/patients");
    await expect(page.getByText("1–20 of 45")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Previous", exact: true }),
    ).toBeDisabled();

    await page.getByRole("button", { name: "Next", exact: true }).click();

    await expect(page.getByText("21–40 of 45")).toBeVisible();
    await expect(patientRow(page, "Page Two Silva")).toBeVisible();
    const pages = api
      .callsTo("GET", "/api/patients/search")
      .map((call) => call.search.get("Page"));
    expect(pages).toEqual(["1", "2"]);
  });

  test("shows an empty state when there are no patients", async ({
    page,
    api,
  }) => {
    mockPatientSearch(api, () => []);
    await page.goto("/patients");

    await expect(
      page.getByRole("heading", { name: "No patients yet" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Add Patient" }).last().click();
    await expect(
      page.getByRole("dialog", { name: "New patient" }),
    ).toBeVisible();
  });
});

test.describe("doctor patient roster", () => {
  test("a doctor sees only their own roster, without admin actions", async ({
    page,
    api,
    signInAs,
  }) => {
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
    api.on(
      "GET",
      "/api/providers/:id/patients",
      paged([
        buildRosterItem({
          patient: ada,
          lastVisit: {
            id: "appointment-1",
            appointmentDateTime: "2026-12-01T04:30:00Z",
            reasonForVisit: "Follow-up on asthma",
          },
        }),
      ]),
    );
    await page.goto("/patients");

    await expect(
      page.getByRole("heading", { name: "My patients", level: 1 }),
    ).toBeVisible();
    await expect(
      patientRow(page, "Ada Silva").getByText("Follow-up on asthma"),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Add Patient" })).toHaveCount(
      0,
    );
    await expect(
      page.getByRole("button", { name: "Actions for Ada Silva" }),
    ).toHaveCount(0);
    const [roster] = api.callsTo("GET", "/api/providers/:id/patients");
    expect(roster.path).toBe("/api/providers/provider-1/patients");
  });
});
