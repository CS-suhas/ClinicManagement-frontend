import type { CreatedResponse } from "@/lib/api";
import { buildClinic, buildProvider, expect, test } from "./fixtures";
import {
  adminMe,
  doctorRow,
  pageOf,
  toasts,
  validationProblem,
} from "./support/admin";

const central = buildClinic();
const harbour = buildClinic({ id: "clinic-2", name: "Harbour Clinic" });
const nimal = buildProvider({ gender: "MALE" });
const kamala = buildProvider({
  id: "provider-2",
  firstName: "Kamala",
  lastName: "Fernando",
  specialty: "Dermatology",
  verificationStatus: "PENDING",
  fee: 4000,
  gender: "FEMALE",
});

test.beforeEach(async ({ api, signInAs }) => {
  api
    .on("GET", "/api/providers/search", pageOf([nimal, kamala]))
    .on("GET", "/api/clinics", [central, harbour]);
  await signInAs(adminMe());
});

test("an admin sees each provider with clinic, status and fee", async ({
  page,
}) => {
  await page.goto("/providers");

  await expect(page.getByRole("heading", { name: "Providers" })).toBeVisible();
  const nimalRow = doctorRow(page, "Nimal Perera");
  await expect(nimalRow).toContainText("General Practice");
  await expect(nimalRow).toContainText("Central Clinic");
  await expect(nimalRow).toContainText("Verified");
  await expect(nimalRow).toContainText("LKR 2,500.00");
  await expect(nimalRow).toContainText("Male");
  await expect(nimalRow.getByRole("button", { name: "Verify" })).toHaveCount(0);

  const kamalaRow = doctorRow(page, "Kamala Fernando");
  await expect(kamalaRow).toContainText("Pending");
  await expect(kamalaRow.getByRole("button", { name: "Verify" })).toBeVisible();
  await expect(kamalaRow.getByRole("button", { name: "Reject" })).toBeVisible();
});

test("an admin adds a provider", async ({ page, api }) => {
  api.respond("POST", "/api/providers", () => ({
    status: 201,
    body: { id: "provider-3" } satisfies CreatedResponse,
  }));

  await page.goto("/providers");
  await page.getByRole("button", { name: "New provider" }).first().click();
  const dialog = page.getByRole("dialog", { name: "New provider" });
  await dialog.getByLabel("First name").fill("Ravi");
  await dialog.getByLabel("Last name").fill("Jayasuriya");
  await dialog.getByLabel("Specialty").fill("Cardiology");
  await dialog.getByLabel("Clinic", { exact: true }).click();
  await page.getByRole("option", { name: "Harbour Clinic" }).click();
  await dialog.getByLabel("Fee").fill("3500.5");
  await dialog.getByLabel("Gender").click();
  await page.getByRole("option", { name: "Male", exact: true }).click();
  await dialog.getByRole("button", { name: "Create provider" }).click();

  await expect(dialog).toBeHidden();
  await expect(toasts(page).getByText("Provider added")).toBeVisible();
  const [create] = api.callsTo("POST", "/api/providers");
  expect(create.body).toEqual({
    id: expect.any(String),
    clinicId: "clinic-2",
    firstName: "Ravi",
    lastName: "Jayasuriya",
    specialty: "Cardiology",
    fee: 3500.5,
    gender: "MALE",
  });
});

test("an admin edits a provider", async ({ page, api }) => {
  api.respond("PUT", "/api/providers/:id", () => {
    api.on(
      "GET",
      "/api/providers/search",
      pageOf([{ ...nimal, specialty: "Family Medicine" }, kamala]),
    );
    return { status: 204 };
  });

  await page.goto("/providers");
  await page.getByRole("button", { name: "Edit Nimal Perera" }).click();
  const dialog = page.getByRole("dialog", { name: "Edit provider" });
  await expect(dialog.getByLabel("First name")).toHaveValue("Nimal");
  await dialog.getByLabel("Specialty").fill("Family Medicine");
  await dialog.getByRole("button", { name: "Save changes" }).click();

  await expect(dialog).toBeHidden();
  await expect(toasts(page).getByText("Provider saved")).toBeVisible();
  await expect(doctorRow(page, "Nimal Perera")).toContainText(
    "Family Medicine",
  );
  const [update] = api.callsTo("PUT", "/api/providers/provider-1");
  expect(update.body).toEqual({
    id: "provider-1",
    clinicId: "clinic-1",
    firstName: "Nimal",
    lastName: "Perera",
    specialty: "Family Medicine",
    fee: 2500,
    gender: "MALE",
  });
});

test("server validation errors appear on the matching field", async ({
  page,
  api,
}) => {
  api.fail(
    "PUT",
    "/api/providers/:id",
    400,
    validationProblem({ Specialty: ["Specialty is not recognised."] }),
  );

  await page.goto("/providers");
  await page.getByRole("button", { name: "Edit Nimal Perera" }).click();
  const dialog = page.getByRole("dialog", { name: "Edit provider" });
  await dialog.getByLabel("Specialty").fill("Wizardry");
  await dialog.getByRole("button", { name: "Save changes" }).click();

  await expect(dialog.getByRole("alert")).toHaveText(
    "Specialty is not recognised.",
  );
  await expect(dialog).toBeVisible();
});

test("an admin deletes a provider", async ({ page, api }) => {
  api.respond("DELETE", "/api/providers/:id", () => {
    api.on("GET", "/api/providers/search", pageOf([kamala]));
    return { status: 204 };
  });

  await page.goto("/providers");
  await page.getByRole("button", { name: "Delete Nimal Perera" }).click();
  const confirm = page.getByRole("alertdialog", { name: "Delete provider?" });
  await expect(confirm).toContainText(
    '"Nimal Perera" will be permanently removed.',
  );
  await confirm.getByRole("button", { name: "Delete" }).click();

  await expect(toasts(page).getByText("Provider deleted")).toBeVisible();
  await expect(doctorRow(page, "Nimal Perera")).toHaveCount(0);
  expect(api.callsTo("DELETE", "/api/providers/provider-1")).toHaveLength(1);
});

test("an admin verifies a pending provider from the list", async ({
  page,
  api,
}) => {
  api.respond("POST", "/api/providers/:id/verify", () => {
    api.on(
      "GET",
      "/api/providers/search",
      pageOf([nimal, { ...kamala, verificationStatus: "VERIFIED" }]),
    );
    return { status: 204 };
  });

  await page.goto("/providers");
  const kamalaRow = doctorRow(page, "Kamala Fernando");
  await kamalaRow.getByRole("button", { name: "Verify" }).click();

  await expect(
    toasts(page).getByText("Kamala Fernando verified"),
  ).toBeVisible();
  await expect(kamalaRow).toContainText("Verified");
  await expect(kamalaRow.getByRole("button", { name: "Verify" })).toHaveCount(
    0,
  );
  expect(api.callsTo("POST", "/api/providers/provider-2/verify")).toHaveLength(
    1,
  );
});

test("an admin rejects selected pending providers in bulk", async ({
  page,
  api,
}) => {
  api.respond("POST", "/api/providers/:id/reject", () => ({ status: 204 }));

  await page.goto("/providers");
  await expect(
    page.getByRole("checkbox", { name: "Select Nimal Perera" }),
  ).toBeDisabled();
  await page.getByRole("checkbox", { name: "Select Kamala Fernando" }).check();
  await page
    .getByRole("region", { name: "Selected rows" })
    .getByRole("button", { name: "Reject pending" })
    .click();
  const confirm = page.getByRole("alertdialog", { name: "Reject 1 doctor?" });
  await expect(confirm).toContainText("Kamala Fernando");
  await confirm.getByRole("button", { name: "Reject" }).click();

  await expect(toasts(page).getByText("1 rejected")).toBeVisible();
  await expect(confirm).toBeHidden();
  expect(api.callsTo("POST", "/api/providers/provider-2/reject")).toHaveLength(
    1,
  );
  expect(api.callsTo("POST", "/api/providers/provider-1/reject")).toHaveLength(
    0,
  );
});

test("an empty provider list invites the admin to add one", async ({
  page,
  api,
}) => {
  api.on("GET", "/api/providers/search", pageOf([]));

  await page.goto("/providers");

  await expect(
    page.getByRole("heading", { name: "No providers yet" }),
  ).toBeVisible();
  await expect(
    page.getByText("Add a provider to start booking visits."),
  ).toBeVisible();
});
