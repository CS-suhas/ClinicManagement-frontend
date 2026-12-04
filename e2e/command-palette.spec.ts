import type { Locator, Page } from "@playwright/test";
import { canAccessRoute, NAV_ITEMS } from "@/features/auth/permissions";
import { ROLES } from "@/features/auth/schemas";
import { expect, test } from "./fixtures";
import {
  buildSearch,
  clinic,
  mockEmptyPages,
  patient,
  provider,
  USERS,
} from "./support/shell";

function palette(page: Page): Locator {
  return page.getByRole("dialog", { name: "Search" });
}

function searchBox(page: Page): Locator {
  return palette(page).getByRole("combobox", {
    name: "Search pages, patients, doctors and clinics",
  });
}

async function openPalette(page: Page): Promise<void> {
  await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
  await page.keyboard.press("Control+k");
  await expect(searchBox(page)).toBeFocused();
}

const found = buildSearch({
  patients: [
    { id: patient.id, name: "Ada Silva", subtitle: "ada@example.com" },
  ],
  providers: [
    {
      id: provider.id,
      name: "Dr Nimal Perera",
      specialty: provider.specialty,
      clinicName: clinic.name,
    },
  ],
  clinics: [{ id: clinic.id, name: clinic.name, address: clinic.address }],
});

test.beforeEach(({ api }) => {
  mockEmptyPages(api);
});

test.describe("pages offered per role", () => {
  for (const role of ROLES) {
    test(`${role} sees only the pages it can open`, async ({
      page,
      api,
      signInAs,
    }) => {
      const me = USERS[role];
      await signInAs(me);
      await page.goto("/dashboard");
      await openPalette(page);

      const expected = NAV_ITEMS.filter((item) =>
        canAccessRoute({ roles: [role] }, item.href),
      ).map((item) => item.label);
      await expect(palette(page).getByRole("option")).toHaveText(expected);
      expect(api.callsTo("GET", "/api/search")).toEqual([]);
    });
  }
});

test.describe("signed in as admin", () => {
  test.beforeEach(async ({ signInAs }) => {
    await signInAs(USERS.admin);
  });

  test("Ctrl+K toggles the palette and Escape closes it", async ({ page }) => {
    await page.goto("/dashboard");

    await openPalette(page);
    await page.keyboard.press("Escape");
    await expect(palette(page)).toBeHidden();

    await page.getByRole("button", { name: "Search (Ctrl K)" }).click();
    await expect(searchBox(page)).toBeFocused();
    await page.keyboard.press("Control+k");
    await expect(palette(page)).toBeHidden();
  });

  test("a single character filters pages without searching the API", async ({
    page,
    api,
  }) => {
    await page.goto("/dashboard");
    await openPalette(page);

    await searchBox(page).fill("v");

    await expect(palette(page).getByRole("option")).toHaveText([
      "Providers",
      "Approvals",
    ]);
    expect(api.callsTo("GET", "/api/search")).toEqual([]);
  });

  test("searching lists patients, doctors and clinics and opens a result", async ({
    page,
    api,
  }) => {
    api.on("GET", "/api/search", found);
    await page.goto("/dashboard");
    await openPalette(page);

    await searchBox(page).fill("Silva");

    const options = palette(page).getByRole("option");
    await expect(options).toHaveText([
      /Ada Silva\s*ada@example\.com/,
      /Dr Nimal Perera\s*General Practice · Central Clinic/,
      /Central Clinic\s*12 Main Street, Colombo/,
    ]);
    const [search] = api.callsTo("GET", "/api/search");
    expect(search.search.get("q")).toBe("Silva");
    expect(search.search.get("limit")).toBe("5");

    await options.filter({ hasText: "Ada Silva" }).click();

    await expect(palette(page)).toBeHidden();
    await expect(page).toHaveURL(`/patients/${patient.id}`);
    await expect(
      page.getByRole("heading", { level: 1, name: "Ada Silva" }),
    ).toBeVisible();
  });

  test("arrow keys and Enter open the highlighted result", async ({
    page,
    api,
  }) => {
    api.on("GET", "/api/search", found);
    await page.goto("/dashboard");
    await openPalette(page);

    await searchBox(page).fill("Central");
    const options = palette(page).getByRole("option");
    await expect(options).toHaveCount(3);
    await expect(options.first()).toHaveAttribute("aria-selected", "true");

    await searchBox(page).press("ArrowDown");
    await searchBox(page).press("ArrowDown");
    await expect(options.nth(2)).toHaveAttribute("aria-selected", "true");
    await searchBox(page).press("Enter");

    await expect(page).toHaveURL(`/clinics/${clinic.id}`);
    await expect(
      page.getByRole("heading", { level: 1, name: clinic.name }),
    ).toBeVisible();
  });

  test("says so when nothing matches", async ({ page, api }) => {
    api.on("GET", "/api/search", buildSearch());
    await page.goto("/dashboard");
    await openPalette(page);

    await searchBox(page).fill("zzz");

    await expect(palette(page)).toContainText('No matches for "zzz".');
    await expect(palette(page).getByRole("option")).toHaveCount(0);
    expect(api.callsTo("GET", "/api/search")).toHaveLength(1);
  });

  test("remembers opened results as recents", async ({ page, api }) => {
    api.on("GET", "/api/search", buildSearch());
    await page.goto("/dashboard");
    await openPalette(page);
    await searchBox(page).fill("Allerg");
    await palette(page).getByRole("option", { name: "Allergies" }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Allergies" }),
    ).toBeVisible();

    await openPalette(page);

    await expect(palette(page).getByRole("option").first()).toHaveText(
      "Allergies",
    );
    await expect(
      palette(page).getByRole("option", { name: "Allergies" }),
    ).toHaveCount(2);
  });
});
