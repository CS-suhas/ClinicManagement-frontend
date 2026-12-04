import type { Locator, Page } from "@playwright/test";
import { buildProvider, expect, test } from "./fixtures";
import {
  adminMe,
  doctorRow,
  type ProviderStore,
  pageOf,
  providerStore,
  toasts,
} from "./support/admin";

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
  fee: null,
});
const sunil = buildProvider({
  id: "provider-4",
  firstName: "Sunil",
  lastName: "Bandara",
  specialty: "Neurology",
  verificationStatus: "REJECTED",
});

let store: ProviderStore;

test.beforeEach(async ({ api, signInAs }) => {
  store = providerStore([nimal, kamala, ravi, sunil]);
  api
    .respond("GET", "/api/providers/search", store.search)
    .respond("POST", "/api/providers/:id/verify", store.decide("VERIFIED"))
    .respond("POST", "/api/providers/:id/reject", store.decide("REJECTED"));
  await signInAs(adminMe());
});

function table(page: Page, tab: string): Locator {
  return page.getByRole("table", { name: `${tab} doctor applications` });
}

function row(page: Page, tab: string, name: string): Locator {
  return doctorRow(table(page, tab), name);
}

test("the pending tab lists applications awaiting review", async ({
  page,
  api,
}) => {
  await page.goto("/approvals");

  await expect(
    page.getByRole("heading", { name: "Doctor approvals" }),
  ).toBeVisible();
  await expect(page.getByRole("tab", { name: "Pending" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  const kamalaRow = row(page, "Pending", "Kamala Fernando");
  await expect(kamalaRow).toContainText("Dermatology");
  await expect(kamalaRow).toContainText("LKR 4,000.00");
  await expect(
    kamalaRow.getByRole("button", { name: "Approve Kamala Fernando" }),
  ).toBeVisible();
  await expect(row(page, "Pending", "Ravi Jayasuriya")).toBeVisible();
  await expect(row(page, "Pending", "Nimal Perera")).toHaveCount(0);
  const [search] = api.callsTo("GET", "/api/providers/search");
  expect(search.search.get("verificationStatus")).toBe("PENDING");
});

test("an admin approves an application", async ({ page, api }) => {
  await page.goto("/approvals");
  await page.getByRole("button", { name: "Approve Kamala Fernando" }).click();

  await expect(
    toasts(page).getByText("Kamala Fernando verified"),
  ).toBeVisible();
  await expect(row(page, "Pending", "Kamala Fernando")).toHaveCount(0);
  expect(api.callsTo("POST", "/api/providers/provider-2/verify")).toHaveLength(
    1,
  );

  await page.getByRole("tab", { name: "Verified" }).click();
  await expect(row(page, "Verified", "Kamala Fernando")).toBeVisible();
});

test("an admin rejects an application", async ({ page, api }) => {
  await page.goto("/approvals");
  await page.getByRole("button", { name: "Reject Ravi Jayasuriya" }).click();

  await expect(
    toasts(page).getByText("Ravi Jayasuriya rejected"),
  ).toBeVisible();
  await expect(row(page, "Pending", "Ravi Jayasuriya")).toHaveCount(0);
  expect(api.callsTo("POST", "/api/providers/provider-3/reject")).toHaveLength(
    1,
  );
});

test("a rejected doctor can still be verified", async ({ page, api }) => {
  await page.goto("/approvals");
  await page.getByRole("tab", { name: "Rejected" }).click();

  const sunilRow = row(page, "Rejected", "Sunil Bandara");
  await expect(sunilRow).toContainText("Rejected");
  await sunilRow
    .getByRole("button", { name: "Verify anyway: Sunil Bandara" })
    .click();

  await expect(toasts(page).getByText("Sunil Bandara verified")).toBeVisible();
  await expect(sunilRow).toHaveCount(0);
  expect(api.callsTo("POST", "/api/providers/provider-4/verify")).toHaveLength(
    1,
  );
});

test("an admin approves every pending application at once", async ({
  page,
  api,
}) => {
  await page.goto("/approvals");
  await page
    .getByRole("checkbox", { name: "Select all rows on this page" })
    .check();
  await page
    .getByRole("region", { name: "Selected rows" })
    .getByRole("button", { name: "Approve 2" })
    .click();
  const confirm = page.getByRole("alertdialog", {
    name: "Approve 2 doctors?",
  });
  await expect(confirm).toContainText("Kamala Fernando, Ravi Jayasuriya");
  await confirm.getByRole("button", { name: "Approve" }).click();

  await expect(toasts(page).getByText("2 verified")).toBeVisible();
  await expect(confirm).toBeHidden();
  await expect(
    page.getByRole("heading", { name: "The queue is clear" }),
  ).toBeVisible();
  expect(
    api.callsTo("POST", "/api/providers/:id/verify").map((call) => call.path),
  ).toEqual([
    "/api/providers/provider-2/verify",
    "/api/providers/provider-3/verify",
  ]);
});

test("a failed approval is reported and the application stays queued", async ({
  page,
  api,
}) => {
  api.fail("POST", "/api/providers/:id/verify", 409, {
    title: "The doctor has already been decided.",
  });

  await page.goto("/approvals");
  await page.getByRole("button", { name: "Approve Kamala Fernando" }).click();

  await expect(toasts(page).getByRole("alert")).toHaveText(
    "Could not verify Kamala Fernando: The doctor has already been decided.",
  );
  await expect(row(page, "Pending", "Kamala Fernando")).toBeVisible();
});

test("a search with no matches offers to clear it", async ({ page, api }) => {
  await page.goto("/approvals");
  await expect(row(page, "Pending", "Kamala Fernando")).toBeVisible();
  await page.getByRole("textbox", { name: "Search doctors" }).fill("zzz");

  await expect(
    page.getByRole("heading", { name: "No doctors match your search" }),
  ).toBeVisible();
  await expect(
    page.getByText('Nothing in pending matches "zzz".'),
  ).toBeVisible();
  expect(
    api
      .callsTo("GET", "/api/providers/search")
      .some((call) => call.search.get("Search") === "zzz"),
  ).toBe(true);
});

test("an empty queue says there is nothing to review", async ({
  page,
  api,
}) => {
  api.on("GET", "/api/providers/search", pageOf([], 100));

  await page.goto("/approvals");

  await expect(
    page.getByRole("heading", { name: "The queue is clear" }),
  ).toBeVisible();
  await expect(
    page.getByText("No doctor applications are waiting for review."),
  ).toBeVisible();
});
