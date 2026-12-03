import type { CreatedResponse } from "@/lib/api";
import { buildClinic, buildProvider, expect, test } from "./fixtures";
import {
  adminMe,
  buildClinicResponse,
  buildClinicSummary,
  pageOf,
  toasts,
  validationProblem,
} from "./support/admin";

const central = buildClinic({ providerCount: 1 });
const quiet = buildClinic({
  id: "clinic-2",
  name: "Quiet Clinic",
  address: null,
  phoneNumber: null,
  providerCount: 0,
});
const doctor = buildProvider();

test.beforeEach(async ({ api, signInAs }) => {
  api
    .on("GET", "/api/clinics/search", pageOf([central, quiet]))
    .on("GET", "/api/providers/directory", pageOf([doctor], 100));
  await signInAs(adminMe());
});

test("an admin sees each clinic with its location, phone and doctors", async ({
  page,
}) => {
  await page.goto("/clinics");

  await expect(page.getByRole("heading", { name: "Clinics" })).toBeVisible();
  const centralRow = page
    .getByRole("row")
    .filter({ hasText: "Central Clinic" });
  await expect(
    centralRow.getByRole("link", { name: "12 Main Street, Colombo" }),
  ).toBeVisible();
  await expect(
    centralRow.getByRole("link", { name: "+94 11 234 5678" }),
  ).toHaveAttribute("href", "tel:+94 11 234 5678");
  await expect(
    centralRow.getByRole("button", {
      name: "1 doctor at Central Clinic, show details",
    }),
  ).toBeVisible();
  await expect(
    centralRow.getByRole("button", { name: "Delete Central Clinic" }),
  ).toBeDisabled();
  await expect(
    page
      .getByRole("row")
      .filter({ hasText: "Quiet Clinic" })
      .getByRole("button", { name: "Delete Quiet Clinic" }),
  ).toBeEnabled();
});

test("expanding a clinic shows its verified doctors and specialties", async ({
  page,
  api,
}) => {
  api.on(
    "GET",
    "/api/clinics/:id/summary",
    buildClinicSummary(buildClinicResponse(), [doctor]),
  );

  await page.goto("/clinics");
  await page
    .getByRole("button", { name: "Show details for Central Clinic" })
    .click();

  await expect(page.getByText("1 verified doctor")).toBeVisible();
  await expect(page.getByText("Specialties: General Practice")).toBeVisible();
  expect(api.callsTo("GET", "/api/clinics/clinic-1/summary")).toHaveLength(1);
});

test("an admin adds a clinic", async ({ page, api }) => {
  const added = buildClinic({
    id: "clinic-3",
    name: "Harbour Clinic",
    address: "1 Harbour Road",
    phoneNumber: "+94 11 555 0000",
    providerCount: 0,
  });
  api.respond("POST", "/api/clinics", () => {
    api.on("GET", "/api/clinics/search", pageOf([central, quiet, added]));
    return { status: 201, body: { id: added.id } satisfies CreatedResponse };
  });

  await page.goto("/clinics");
  await page.getByRole("button", { name: "New clinic" }).first().click();
  const dialog = page.getByRole("dialog", { name: "New clinic" });
  await dialog.getByLabel("Name").fill("Harbour Clinic");
  await dialog.getByLabel("Location (optional)").fill("1 Harbour Road");
  await dialog.getByLabel("Phone number (optional)").fill("+94 11 555 0000");
  await dialog.getByRole("button", { name: "Create clinic" }).click();

  await expect(dialog).toBeHidden();
  await expect(toasts(page).getByText("Clinic added")).toBeVisible();
  await expect(
    page.getByRole("row").filter({ hasText: "Harbour Clinic" }),
  ).toBeVisible();
  const [create] = api.callsTo("POST", "/api/clinics");
  expect(create.body).toMatchObject({
    id: expect.any(String),
    name: "Harbour Clinic",
    address: "1 Harbour Road",
    phoneNumber: "+94 11 555 0000",
  });
});

test("an admin renames a clinic", async ({ page, api }) => {
  api.respond("PUT", "/api/clinics/:id", () => {
    api.on(
      "GET",
      "/api/clinics/search",
      pageOf([{ ...central, name: "Central Health" }, quiet]),
    );
    return { status: 204 };
  });

  await page.goto("/clinics");
  await page.getByRole("button", { name: "Edit Central Clinic" }).click();
  const dialog = page.getByRole("dialog", { name: "Edit clinic" });
  await expect(dialog.getByLabel("Location (optional)")).toHaveValue(
    "12 Main Street, Colombo",
  );
  await dialog.getByLabel("Name").fill("Central Health");
  await dialog.getByRole("button", { name: "Save changes" }).click();

  await expect(dialog).toBeHidden();
  await expect(toasts(page).getByText("Clinic saved")).toBeVisible();
  await expect(
    page.getByRole("row").filter({ hasText: "Central Health" }),
  ).toBeVisible();
  const [update] = api.callsTo("PUT", "/api/clinics/clinic-1");
  expect(update.body).toEqual({
    id: "clinic-1",
    name: "Central Health",
    address: "12 Main Street, Colombo",
    phoneNumber: "+94 11 234 5678",
  });
});

test("server validation errors appear on the matching field", async ({
  page,
  api,
}) => {
  api.fail(
    "POST",
    "/api/clinics",
    400,
    validationProblem({ Name: ["A clinic with this name already exists."] }),
  );

  await page.goto("/clinics");
  await page.getByRole("button", { name: "New clinic" }).first().click();
  const dialog = page.getByRole("dialog", { name: "New clinic" });
  await dialog.getByLabel("Name").fill("Central Clinic");
  await dialog.getByRole("button", { name: "Create clinic" }).click();

  await expect(dialog.getByRole("alert")).toHaveText(
    "A clinic with this name already exists.",
  );
  await expect(dialog.getByLabel("Name")).toHaveValue("Central Clinic");
});

test("an admin deletes a clinic with no doctors", async ({ page, api }) => {
  api.on("GET", "/api/providers/search", pageOf([], 1));
  api.respond("DELETE", "/api/clinics/:id", () => {
    api.on("GET", "/api/clinics/search", pageOf([central]));
    return { status: 204 };
  });

  await page.goto("/clinics");
  await page.getByRole("button", { name: "Delete Quiet Clinic" }).click();
  const confirm = page.getByRole("alertdialog", { name: "Delete clinic?" });
  await expect(confirm).toContainText(
    '"Quiet Clinic" will be permanently removed.',
  );
  await confirm.getByRole("button", { name: "Delete" }).click();

  await expect(toasts(page).getByText("Clinic deleted")).toBeVisible();
  await expect(
    page.getByRole("row").filter({ hasText: "Quiet Clinic" }),
  ).toHaveCount(0);
  const [check] = api.callsTo("GET", "/api/providers/search");
  expect(check.search.get("clinicId")).toBe("clinic-2");
  expect(api.callsTo("DELETE", "/api/clinics/clinic-2")).toHaveLength(1);
});

test("an empty clinic list invites the admin to add one", async ({
  page,
  api,
}) => {
  api
    .on("GET", "/api/clinics/search", pageOf([]))
    .on("GET", "/api/providers/directory", pageOf([], 100));

  await page.goto("/clinics");

  await expect(
    page.getByRole("heading", { name: "No clinics yet" }),
  ).toBeVisible();
  await expect(
    page.getByText("Add the first clinic to see it here."),
  ).toBeVisible();
});
