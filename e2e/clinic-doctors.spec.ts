import type { Locator, Page } from "@playwright/test";
import { buildProvider, expect, test } from "./fixtures";
import {
  buildClinicResponse,
  clinicAdminMe,
  doctorRow,
  type ProviderStore,
  providerStore,
  toasts,
} from "./support/admin";

const central = buildClinicResponse();
const harbour = buildClinicResponse({
  id: "clinic-2",
  name: "Harbour Clinic",
  address: null,
  phoneNumber: null,
});
const nimal = buildProvider();
const kamala = buildProvider({
  id: "provider-2",
  firstName: "Kamala",
  lastName: "Fernando",
  specialty: "Dermatology",
  verificationStatus: "PENDING",
  fee: 4000,
});
const ravi = buildProvider({
  id: "provider-3",
  firstName: "Ravi",
  lastName: "Jayasuriya",
  specialty: "Cardiology",
  verificationStatus: "PENDING",
});
const dilani = buildProvider({
  id: "provider-5",
  clinicId: harbour.id,
  clinicName: harbour.name,
  firstName: "Dilani",
  lastName: "Wickrama",
  specialty: "Paediatrics",
  verificationStatus: "PENDING",
});

let store: ProviderStore;

test.beforeEach(async ({ api }) => {
  store = providerStore([nimal, kamala, ravi, dilani]);
  api
    .on("GET", `/api/clinics/${central.id}`, central)
    .on("GET", `/api/clinics/${harbour.id}`, harbour)
    .respond("GET", "/api/clinics/:id/providers", store.ofClinic)
    .respond("POST", "/api/providers/:id/verify", store.decide("VERIFIED"))
    .respond("POST", "/api/providers/:id/reject", store.decide("REJECTED"));
});

function roster(page: Page, caption: string): Locator {
  return page.getByRole("table", { name: caption });
}

function row(page: Page, caption: string, name: string): Locator {
  return doctorRow(roster(page, caption), name);
}

test("a clinic admin sees join requests for their clinic", async ({
  page,
  api,
  signInAs,
}) => {
  await signInAs(clinicAdminMe([central.id]));
  await page.goto("/clinic-doctors");

  await expect(
    page.getByRole("heading", { name: "Central Clinic" }),
  ).toBeVisible();
  await expect(
    page.getByRole("tab", { name: "Join requests 2" }),
  ).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tab", { name: "Doctors 1" })).toBeVisible();
  const kamalaRow = row(page, "Join requests", "Kamala Fernando");
  await expect(kamalaRow).toContainText("Dermatology");
  await expect(kamalaRow).toContainText("LKR 4,000.00");
  await expect(
    kamalaRow.getByRole("button", { name: "Admit Kamala Fernando" }),
  ).toBeVisible();
  await expect(
    kamalaRow.getByRole("button", { name: "Decline Kamala Fernando" }),
  ).toBeVisible();
  await expect(row(page, "Join requests", "Dilani Wickrama")).toHaveCount(0);
  expect(api.callsTo("GET", `/api/clinics/${harbour.id}/providers`)).toEqual(
    [],
  );
});

test("a clinic admin admits a doctor", async ({ page, api, signInAs }) => {
  await signInAs(clinicAdminMe([central.id]));
  await page.goto("/clinic-doctors");
  await page.getByRole("button", { name: "Admit Kamala Fernando" }).click();

  await expect(
    toasts(page).getByText("Kamala Fernando admitted"),
  ).toBeVisible();
  await expect(row(page, "Join requests", "Kamala Fernando")).toHaveCount(0);
  expect(api.callsTo("POST", "/api/providers/provider-2/verify")).toHaveLength(
    1,
  );

  await page.getByRole("tab", { name: "Doctors 2" }).click();
  const admitted = row(page, "Doctors", "Kamala Fernando");
  await expect(admitted).toContainText("Verified");
  await expect(
    admitted.getByRole("button", { name: /^(Admit|Decline) / }),
  ).toHaveCount(0);
});

test("a clinic admin declines a doctor and can admit them later", async ({
  page,
  api,
  signInAs,
}) => {
  await signInAs(clinicAdminMe([central.id]));
  await page.goto("/clinic-doctors");
  await page.getByRole("button", { name: "Decline Ravi Jayasuriya" }).click();

  await expect(
    toasts(page).getByText("Ravi Jayasuriya declined"),
  ).toBeVisible();
  expect(api.callsTo("POST", "/api/providers/provider-3/reject")).toHaveLength(
    1,
  );

  await page.getByRole("tab", { name: "Declined 1" }).click();
  const declined = row(page, "Declined", "Ravi Jayasuriya");
  await expect(declined).toContainText("Rejected");
  await expect(
    declined.getByRole("button", { name: "Decline Ravi Jayasuriya" }),
  ).toHaveCount(0);
  await declined.getByRole("button", { name: "Admit Ravi Jayasuriya" }).click();

  await expect(
    toasts(page).getByText("Ravi Jayasuriya admitted"),
  ).toBeVisible();
  expect(api.callsTo("POST", "/api/providers/provider-3/verify")).toHaveLength(
    1,
  );
});

test("a failed admission is reported and the request stays open", async ({
  page,
  api,
  signInAs,
}) => {
  api.fail("POST", "/api/providers/:id/verify", 403);
  await signInAs(clinicAdminMe([central.id]));
  await page.goto("/clinic-doctors");
  await page.getByRole("button", { name: "Admit Kamala Fernando" }).click();

  await expect(toasts(page).getByRole("alert")).toHaveText(
    "Could not admit Kamala Fernando: You do not have permission to do that.",
  );
  await expect(row(page, "Join requests", "Kamala Fernando")).toBeVisible();
});

test("an admin of two clinics switches between them", async ({
  page,
  api,
  signInAs,
}) => {
  await signInAs(clinicAdminMe([central.id, harbour.id]));
  await page.goto("/clinic-doctors");
  await expect(row(page, "Join requests", "Kamala Fernando")).toBeVisible();

  await page.getByRole("combobox", { name: "Clinic" }).click();
  await page.getByRole("option", { name: "Harbour Clinic" }).click();

  await expect(
    page.getByRole("heading", { name: "Harbour Clinic" }),
  ).toBeVisible();
  await expect(row(page, "Join requests", "Dilani Wickrama")).toBeVisible();
  await expect(row(page, "Join requests", "Kamala Fernando")).toHaveCount(0);
  expect(
    api.callsTo("GET", `/api/clinics/${harbour.id}/providers`).length,
  ).toBeGreaterThan(0);
});

test("a clinic with no pending requests shows an empty queue", async ({
  page,
  api,
  signInAs,
}) => {
  api.on("GET", "/api/clinics/:id/providers", [nimal]);
  await signInAs(clinicAdminMe([central.id]));
  await page.goto("/clinic-doctors");

  await expect(
    page.getByRole("heading", { name: "No join requests" }),
  ).toBeVisible();
  await expect(
    page.getByText("Doctors who apply to join your clinic appear here"),
  ).toBeVisible();
});

test("a clinic admin without a clinic is told to get assigned", async ({
  page,
  signInAs,
}) => {
  await signInAs(clinicAdminMe([]));
  await page.goto("/clinic-doctors");

  await expect(
    page.getByRole("heading", { name: "You do not administer a clinic" }),
  ).toBeVisible();
});
