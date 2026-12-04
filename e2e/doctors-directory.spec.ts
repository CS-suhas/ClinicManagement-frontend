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
import {
  buildBusySlots,
  buildClinicResponse,
  buildDirectory,
  buildProviderSummary,
} from "./support/directory";

const NOW = new Date("2026-12-10T03:00:00Z");

const central = buildClinic({ providerCount: 2 });
const lake = buildClinic({
  id: "clinic-2",
  name: "Lake Clinic",
  address: "5 Lake Road, Kandy",
  phoneNumber: "+94 81 222 3333",
});

const nimal = buildProvider({ gender: "MALE" });
const amara = buildProvider({
  id: "provider-2",
  clinicId: lake.id,
  clinicName: lake.name,
  firstName: "Amara",
  lastName: "Fernando",
  specialty: "Cardiology",
  fee: 6000,
  gender: "FEMALE",
});
const ravi = buildProvider({
  id: "provider-3",
  firstName: "Ravi",
  lastName: "Kumar",
  specialty: "Dermatology",
  fee: 4000,
  gender: "MALE",
});
const providers = [nimal, amara, ravi];

function doctorCard(page: Page, name: string): Locator {
  return page
    .getByRole("article")
    .filter({ has: page.getByRole("link", { name }) });
}

function doctorCount(page: Page): Locator {
  return page.getByRole("heading", { level: 2, name: /doctors? available/ });
}

function searchBox(page: Page): Locator {
  return page.getByRole("textbox", {
    name: "Search by doctor, specialty or place",
  });
}

test.beforeEach(async ({ page, api }) => {
  await page.clock.install({ time: NOW });
  await page.clock.resume();
  api
    .on("GET", "/api/clinics", [central, lake])
    .respond("GET", "/api/providers/directory", (_request, url): Reply => {
      const clinicId = url.searchParams.get("clinicId");
      return {
        body: buildDirectory(
          clinicId
            ? providers.filter((p) => p.clinicId === clinicId)
            : providers,
        ),
      };
    })
    .on("GET", "/api/appointment-settings", buildSettings());
});

test.describe("doctor directory", () => {
  test("a signed-out visitor browses every listed doctor", async ({
    page,
    api,
  }) => {
    await page.goto("/doctors");

    await expect(
      page.getByRole("heading", { level: 1, name: "Find doctors" }),
    ).toBeVisible();
    await expect(doctorCount(page)).toHaveText("3 doctors available");

    const card = doctorCard(page, "Dr. Amara Fernando");
    await expect(card).toContainText("LKR 6,000.00 consultation fee at clinic");
    await expect(card).toContainText("Lake Clinic");
    await expect(card).toContainText("Cardiology");
    await expect(card).toContainText("5 Lake Road, Kandy");
    await expect(
      card.getByRole("link", { name: "+94 81 222 3333" }),
    ).toHaveAttribute("href", "tel:+94 81 222 3333");
    await expect(
      page.getByRole("link", { name: "Dr. Nimal Perera" }),
    ).toHaveAttribute("href", "/doctors/provider-1");
    await expect(page.getByRole("link", { name: "Log in" })).toHaveAttribute(
      "href",
      "/login?next=%2Fdoctors",
    );

    const [search] = api.callsTo("GET", "/api/providers/directory");
    expect(search.search.get("clinicId")).toBeNull();
    expect(search.search.get("Page")).toBe("1");
    expect(search.search.get("PageSize")).toBe("100");
  });

  test("searching narrows the list and keeps the query in the URL", async ({
    page,
  }) => {
    await page.goto("/doctors");
    await expect(doctorCount(page)).toHaveText("3 doctors available");

    await searchBox(page).fill("kandy");
    await expect(doctorCount(page)).toHaveText("1 doctor available");
    await expect(doctorCard(page, "Dr. Amara Fernando")).toBeVisible();
    await expect(page).toHaveURL(/\/doctors\?q=kandy$/);

    await searchBox(page).fill("derma");
    await expect(doctorCount(page)).toHaveText("1 doctor available");
    await expect(doctorCard(page, "Dr. Ravi Kumar")).toBeVisible();

    await searchBox(page).fill("orthopaedics");
    await expect(doctorCount(page)).toHaveText("0 doctors available");
    await expect(
      page.getByText("No doctors match these filters"),
    ).toBeVisible();
  });

  test("specialty, gender and fee filters combine and clear together", async ({
    page,
  }) => {
    await page.goto("/doctors");
    await expect(doctorCount(page)).toHaveText("3 doctors available");

    await page.getByRole("radio", { name: "Male doctor", exact: true }).click();
    await expect(doctorCount(page)).toHaveText("2 doctors available");
    await expect(doctorCard(page, "Dr. Amara Fernando")).toHaveCount(0);

    await page.getByRole("combobox", { name: "Specialty" }).click();
    await expect(page.getByRole("option")).toHaveText([
      "All specialties",
      "Cardiology",
      "Dermatology",
      "General Practice",
    ]);
    await page.getByRole("option", { name: "Dermatology" }).click();
    await expect(doctorCount(page)).toHaveText("1 doctor available");
    await expect(doctorCard(page, "Dr. Ravi Kumar")).toBeVisible();
    await expect(page).toHaveURL(/specialty=Dermatology/);

    const filters = page.getByRole("complementary", { name: "Filters" });
    const thumbs = filters.getByRole("slider");
    await thumbs.last().focus();
    await page.keyboard.press("PageDown");
    await page.keyboard.press("PageDown");
    await page.keyboard.press("PageDown");
    await expect(filters).toContainText("LKR 2,500");
    await expect(
      page.getByText("No doctors match these filters"),
    ).toBeVisible();

    await filters.getByRole("button", { name: "Clear all" }).click();
    await expect(doctorCount(page)).toHaveText("3 doctors available");
    await expect(
      page.getByRole("radio", { name: "All", exact: true }),
    ).toBeChecked();
    await expect(
      page.getByRole("combobox", { name: "Specialty" }),
    ).toContainText("All specialties");
    await expect(page).toHaveURL(/\/doctors$/);
  });

  test("filters from the link are applied on arrival", async ({ page }) => {
    await page.goto("/doctors?q=perera&specialty=general%20practice");

    await expect(searchBox(page)).toHaveValue("perera");
    await expect(
      page.getByRole("combobox", { name: "Specialty" }),
    ).toContainText("general practice");
    await expect(doctorCount(page)).toHaveText("1 doctor available");
    await expect(doctorCard(page, "Dr. Nimal Perera")).toBeVisible();
  });

  test("choosing a clinic reloads the directory for that clinic", async ({
    page,
    api,
  }) => {
    await page.goto("/doctors");
    await expect(doctorCount(page)).toHaveText("3 doctors available");

    await page.getByRole("combobox", { name: "Clinic" }).click();
    await page.getByRole("option", { name: "Lake Clinic" }).click();

    await expect(page).toHaveURL(/\/doctors\?clinicId=clinic-2$/);
    await expect(page.getByText("Doctors at Lake Clinic.")).toBeVisible();
    await expect(doctorCount(page)).toHaveText("1 doctor available");
    expect(
      api
        .callsTo("GET", "/api/providers/directory")
        .map((call) => call.search.get("clinicId")),
    ).toEqual([null, lake.id]);

    await page.getByRole("link", { name: "Show all doctors" }).click();
    await expect(page).toHaveURL(/\/doctors$/);
    await expect(doctorCount(page)).toHaveText("3 doctors available");
  });

  test("an empty directory says nothing matches", async ({ page, api }) => {
    api.on("GET", "/api/providers/directory", buildDirectory([]));

    await page.goto("/doctors");

    await expect(doctorCount(page)).toHaveText("0 doctors available");
    await expect(
      page.getByText("No doctors match these filters"),
    ).toBeVisible();
  });

  test("a failed load shows the error and recovers on retry", async ({
    page,
    api,
  }) => {
    let failures = 1;
    api.respond("GET", "/api/providers/directory", (): Reply => {
      if (failures-- > 0)
        return { status: 422, body: { detail: "Directory is unavailable" } };
      return { body: buildDirectory(providers) };
    });

    await page.goto("/doctors");

    const alert = page
      .getByRole("alert")
      .filter({ hasText: "Directory is unavailable" });
    await expect(alert).toBeVisible();
    await alert.getByRole("button", { name: "Retry" }).click();
    await expect(doctorCount(page)).toHaveText("3 doctors available");
  });
});

test.describe("doctor detail page", () => {
  test.beforeEach(({ api }) => {
    api
      .on("GET", "/api/providers/provider-2", amara)
      .on(
        "GET",
        "/api/providers/:id/summary",
        buildProviderSummary({
          provider: amara,
          clinic: buildClinicResponse({ id: lake.id, name: lake.name }),
        }),
      )
      .respond(
        "GET",
        "/api/providers/:id/busy-slots",
        (_request, url): Reply => ({
          body: buildBusySlots(amara.id, url.searchParams.get("date") ?? ""),
        }),
      );
  });

  test("a signed-out visitor opens a doctor's profile from the directory", async ({
    page,
    api,
  }) => {
    await page.goto("/doctors");
    await page.getByRole("link", { name: "Dr. Amara Fernando" }).click();

    await expect(page).toHaveURL(/\/doctors\/provider-2$/);
    await expect(
      page.getByRole("heading", { level: 1, name: "Dr. Amara Fernando" }),
    ).toBeVisible();
    const profile = page.getByRole("region", { name: "Dr. Amara Fernando" });
    await expect(profile).toContainText("Cardiology");
    await expect(profile).toContainText("LKR 6,000.00");
    await expect(
      profile.getByRole("button", { name: "Clinic Lake Clinic, show details" }),
    ).toBeVisible();
    await expect(
      profile.getByRole("link", { name: "Find a doctor here" }),
    ).toHaveAttribute("href", "/doctors?clinicId=clinic-2");
    await expect(
      page
        .getByRole("navigation", { name: "Breadcrumb" })
        .getByRole("link", { name: "Find doctors" }),
    ).toHaveAttribute("href", "/doctors");
    await expect(page.getByRole("link", { name: "Log in" })).toHaveAttribute(
      "href",
      "/login?next=%2Fdoctors%2Fprovider-2",
    );
    expect(api.callsTo("GET", "/api/providers/provider-2")).toHaveLength(1);
  });

  test("an unverified doctor cannot be booked", async ({ page, api }) => {
    api.on("GET", "/api/providers/provider-2", {
      ...amara,
      verificationStatus: "PENDING",
    });

    await page.goto("/doctors/provider-2");

    await expect(
      page.getByText("This doctor is not available to book."),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Browse all doctors" }),
    ).toHaveAttribute("href", "/doctors");
    await expect(
      page.getByRole("button", { name: "Book appointment" }),
    ).toHaveCount(0);
  });

  test("an unknown doctor is shown as unavailable", async ({ page, api }) => {
    api
      .fail("GET", "/api/providers/missing", 404, { title: "Not found" })
      .fail("GET", "/api/providers/missing/summary", 404, {
        title: "Not found",
      });

    await page.goto("/doctors/missing");

    await expect(
      page.getByText("This doctor is not available to book."),
    ).toBeVisible();
  });

  test("says when no slot is free in the next week", async ({ page, api }) => {
    api.fail("GET", "/api/providers/:id/summary", 404, { title: "Not found" });

    await page.goto("/doctors/provider-2");

    await expect(
      page.getByRole("region", { name: "Dr. Amara Fernando" }),
    ).toContainText("No free slot in the next week");
  });

  test("a signed-in doctor is told only patients can book", async ({
    page,
    signInAs,
  }) => {
    await signInAs(
      buildMe({
        roles: ["doctor"],
        displayName: "Dr. Nimal Perera",
        provider: {
          id: nimal.id,
          clinicId: central.id,
          verificationStatus: "VERIFIED",
        },
      }),
    );

    await page.goto("/doctors/provider-2");
    await expect(
      page.getByRole("link", { name: "Go to dashboard" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Book appointment" }).click();

    const dialog = page.getByRole("dialog", { name: "Patient accounts only" });
    await expect(dialog).toContainText(
      "You are signed in as Dr. Nimal Perera, which has no patient profile yet.",
    );
    await expect(
      dialog.getByRole("link", { name: "Create patient profile" }),
    ).toHaveAttribute(
      "href",
      "/onboarding?as=patient&next=%2Fdoctors%2Fprovider-2",
    );
    await dialog.getByRole("button", { name: "Close" }).click();
    await expect(dialog).toHaveCount(0);
  });
});

test.describe("doctor detail availability", { tag: "@tz" }, () => {
  test("shows the next free slot the server reports in clinic time", async ({
    page,
    api,
  }) => {
    api.on("GET", "/api/providers/provider-2", amara).on(
      "GET",
      "/api/providers/:id/summary",
      buildProviderSummary({
        provider: amara,
        nextAvailableStart: "2026-12-10T10:00:00+05:30",
      }),
    );

    await page.goto("/doctors/provider-2");

    await expect(
      page.getByRole("region", { name: "Dr. Amara Fernando" }).locator("time"),
    ).toHaveText(/^today 10:00\sAM$/);
  });

  test("searches clinic days for a free slot when the server has none", async ({
    page,
    api,
  }) => {
    const fullDay = ["09:00", "09:30", "10:00", "10:30", "11:00", "11:30"].map(
      (time) => `2026-12-10T${time}:00+05:30`,
    );
    api
      .on("GET", "/api/providers/provider-2", amara)
      .on(
        "GET",
        "/api/providers/:id/summary",
        buildProviderSummary({ provider: amara, nextAvailableStart: null }),
      )
      .respond(
        "GET",
        "/api/providers/:id/busy-slots",
        (_request, url): Reply => {
          const date = url.searchParams.get("date") ?? "";
          return {
            body: buildBusySlots(
              amara.id,
              date,
              date === "2026-12-10" ? fullDay : [],
            ),
          };
        },
      );

    await page.goto("/doctors/provider-2");

    await expect(
      page.getByRole("region", { name: "Dr. Amara Fernando" }).locator("time"),
    ).toHaveText(/^Fri 9:00\sAM$/);
    expect(
      api
        .callsTo("GET", "/api/providers/provider-2/busy-slots")
        .map((call) => call.search.get("date")),
    ).toEqual(["2026-12-10", "2026-12-11"]);
  });
});
