import type { Locator, Page } from "@playwright/test";
import type { AllergyTypeResponse } from "@/lib/api";
import { buildMe, buildPatient, expect, test } from "./fixtures";
import type { MockApi, Reply } from "./mock-api";
import { buildAllergyType, notifications, paged } from "./support/patients";

const peanuts = buildAllergyType({
  id: "allergy-1",
  name: "Peanuts",
  patientCount: 2,
});
const latex = buildAllergyType({
  id: "allergy-2",
  name: "Latex",
  patientCount: 0,
});

function mockAllergySearch(
  api: MockApi,
  results: (search: string) => AllergyTypeResponse[],
): void {
  api.respond("GET", "/api/allergy-types/search", (_request, url): Reply => {
    return { body: paged(results(url.searchParams.get("Search") ?? "")) };
  });
}

function allergyRow(page: Page, name: string): Locator {
  return page.getByRole("row").filter({ hasText: name });
}

test.beforeEach(async ({ api, signInAs }) => {
  await signInAs(buildMe({ roles: ["admin"] }));
  mockAllergySearch(api, () => [peanuts, latex]);
});

test("lists allergy types with usage and blocks deleting ones in use", async ({
  page,
  api,
}) => {
  api.on("GET", "/api/allergy-types/:id/patients", [
    buildPatient(),
    buildPatient({ id: "patient-2", firstName: "Ben", lastName: "Fernando" }),
  ]);
  await page.goto("/allergies");

  await expect(
    page.getByRole("heading", { name: "Allergies", level: 1 }),
  ).toBeVisible();
  await expect(allergyRow(page, "Peanuts")).toContainText("2");
  await expect(
    page.getByRole("button", { name: "Delete Peanuts" }),
  ).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "Delete Latex" }),
  ).toBeEnabled();

  await page.getByRole("button", { name: "Show details for Peanuts" }).click();
  await expect(page.getByText("Recorded for 2 patients")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Patient Ben Fernando, show details" }),
  ).toBeVisible();
  const [usage] = api.callsTo("GET", "/api/allergy-types/:id/patients");
  expect(usage.path).toBe("/api/allergy-types/allergy-1/patients");
});

test("creates an allergy type", async ({ page, api }) => {
  api.on("POST", "/api/allergy-types", { id: "allergy-3" });
  await page.goto("/allergies");
  await expect(allergyRow(page, "Peanuts")).toBeVisible();

  await page.getByRole("button", { name: "New allergy" }).click();
  const dialog = page.getByRole("dialog", { name: "New allergy" });
  await dialog.getByRole("button", { name: "Create allergy" }).click();
  await expect(dialog.getByText("Allergy name is required")).toBeVisible();
  expect(api.callsTo("POST", "/api/allergy-types")).toEqual([]);

  await dialog.getByLabel("Allergy name").fill("  Shellfish ");
  mockAllergySearch(api, () => [
    peanuts,
    latex,
    buildAllergyType({ id: "allergy-3", name: "Shellfish" }),
  ]);
  await dialog.getByRole("button", { name: "Create allergy" }).click();

  await expect(dialog).toBeHidden();
  await expect(notifications(page).getByText("Allergy added")).toBeVisible();
  await expect(allergyRow(page, "Shellfish")).toBeVisible();
  const [request] = api.callsTo("POST", "/api/allergy-types");
  expect(request.body).toEqual({ id: expect.any(String), name: "Shellfish" });
});

test("shows a server field error on the name input", async ({ page, api }) => {
  api.fail("POST", "/api/allergy-types", 400, {
    title: "One or more validation errors occurred.",
    errors: { Name: ["An allergy named Latex already exists"] },
  });
  await page.goto("/allergies");

  await page.getByRole("button", { name: "New allergy" }).click();
  const dialog = page.getByRole("dialog", { name: "New allergy" });
  await dialog.getByLabel("Allergy name").fill("Latex");
  await dialog.getByRole("button", { name: "Create allergy" }).click();

  await expect(dialog.getByRole("alert")).toHaveText(
    "An allergy named Latex already exists",
  );
  await expect(dialog).toBeVisible();
});

test("renames an allergy type", async ({ page, api }) => {
  api.on("PUT", "/api/allergy-types/:id", undefined);
  await page.goto("/allergies");

  await page.getByRole("button", { name: "Edit Latex" }).click();
  const dialog = page.getByRole("dialog", { name: "Edit allergy" });
  await expect(dialog.getByLabel("Allergy name")).toHaveValue("Latex");
  await dialog.getByLabel("Allergy name").fill("Natural rubber latex");
  await dialog.getByRole("button", { name: "Save changes" }).click();

  await expect(dialog).toBeHidden();
  await expect(notifications(page).getByText("Allergy saved")).toBeVisible();
  const [request] = api.callsTo("PUT", "/api/allergy-types/:id");
  expect(request.path).toBe("/api/allergy-types/allergy-2");
  expect(request.body).toEqual({
    id: "allergy-2",
    name: "Natural rubber latex",
  });
});

test("deletes an unused allergy type after confirmation", async ({
  page,
  api,
}) => {
  api.on("DELETE", "/api/allergy-types/:id", undefined);
  await page.goto("/allergies");

  await page.getByRole("button", { name: "Delete Latex" }).click();
  const confirm = page.getByRole("alertdialog", { name: "Delete allergy?" });
  await expect(confirm).toContainText('"Latex" will be permanently removed.');
  mockAllergySearch(api, () => [peanuts]);
  await confirm.getByRole("button", { name: "Delete" }).click();

  await expect(notifications(page).getByText("Allergy deleted")).toBeVisible();
  await expect(allergyRow(page, "Latex")).toHaveCount(0);
  const [request] = api.callsTo("DELETE", "/api/allergy-types/:id");
  expect(request.path).toBe("/api/allergy-types/allergy-2");
});

test("searches allergy types and clears a search with no matches", async ({
  page,
  api,
}) => {
  mockAllergySearch(api, (search) =>
    [peanuts, latex].filter((a) =>
      a.name.toLowerCase().includes(search.toLowerCase()),
    ),
  );
  await page.goto("/allergies");
  const search = page.getByRole("textbox", { name: "Search allergies…" });

  await search.fill("pea");
  await expect(allergyRow(page, "Latex")).toHaveCount(0);
  await expect(allergyRow(page, "Peanuts")).toBeVisible();
  expect(
    api
      .callsTo("GET", "/api/allergy-types/search")
      .map((call) => call.search.get("Search")),
  ).toContain("pea");

  await search.fill("zzz");
  await expect(
    page.getByRole("heading", { name: "No allergies match" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(search).toHaveValue("");
  await expect(allergyRow(page, "Latex")).toBeVisible();
});

test("shows an empty state when no allergy types exist", async ({
  page,
  api,
}) => {
  mockAllergySearch(api, () => []);
  await page.goto("/allergies");

  await expect(
    page.getByRole("heading", { name: "No allergies yet" }),
  ).toBeVisible();
  await expect(
    page.getByText("Add the first allergy to see it here."),
  ).toBeVisible();
  await page.getByRole("button", { name: "New allergy" }).last().click();
  await expect(page.getByRole("dialog", { name: "New allergy" })).toBeVisible();
});
