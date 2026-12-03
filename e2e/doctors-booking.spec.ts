import {
  buildClinic,
  buildMe,
  buildPatient,
  buildProvider,
  buildSettings,
  expect,
  test,
} from "./fixtures";
import type { Reply } from "./mock-api";

const NOW = new Date("2026-12-10T03:00:00Z");
const CLINIC_TODAY = "2026-12-10";

const clinic = buildClinic();
const provider = buildProvider();
const patient = buildPatient();

test.beforeEach(async ({ page, api }) => {
  await page.clock.install({ time: NOW });
  await page.clock.resume();
  api
    .on("GET", "/api/clinics", [clinic])
    .on("GET", "/api/providers/directory", {
      items: [provider],
      totalCount: 1,
      page: 1,
      pageSize: 100,
    })
    .on("GET", "/api/appointment-settings", buildSettings())
    .respond("GET", "/api/providers/:id/busy-slots", (_request, url): Reply => {
      const date = url.searchParams.get("date") ?? "";
      return {
        body: {
          providerId: provider.id,
          date,
          appointmentDurationMinutes: 30,
          busyStartTimes:
            date === CLINIC_TODAY ? [`${CLINIC_TODAY}T09:30:00+05:30`] : [],
        },
      };
    })
    .on("GET", "/api/patients/:id", patient);
});

test.describe("booking from the doctor directory", { tag: "@tz" }, () => {
  test("a patient books a free slot on the clinic's today", async ({
    page,
    api,
    signInAs,
  }) => {
    await signInAs(
      buildMe({ roles: ["patient"], patient: { id: patient.id } }),
    );
    api.on("POST", "/api/appointments", { id: "appointment-1" });

    await page.goto("/doctors");
    await page.getByRole("button", { name: "Book appointment" }).click();

    const picker = page.getByRole("dialog", { name: "Pick a time slot" });
    await expect(picker.getByRole("tab", { name: "Today" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(
      picker.getByRole("button", { name: "9:30 AM" }),
    ).toBeDisabled();
    await picker.getByRole("button", { name: "10:00 AM" }).click();
    await picker.getByRole("button", { name: "Continue" }).click();

    const details = page.getByRole("dialog", {
      name: "Confirm your appointment",
    });
    await expect(details.getByText("Ada Silva")).toBeVisible();
    await details
      .getByLabel("Reason for visit (optional)")
      .fill("Persistent cough");
    await details.getByRole("button", { name: "Book appointment" }).click();

    await expect(
      page.getByRole("dialog", { name: "Appointment booked" }),
    ).toBeVisible();
    const [booking] = api.callsTo("POST", "/api/appointments");
    expect(booking.body).toMatchObject({
      patientId: patient.id,
      providerId: provider.id,
      appointmentDateTime: `${CLINIC_TODAY}T10:00:00+05:30`,
      reasonForVisit: "Persistent cough",
    });
  });

  test("a patient is told when the slot was just taken", async ({
    page,
    api,
    signInAs,
  }) => {
    await signInAs(
      buildMe({ roles: ["patient"], patient: { id: patient.id } }),
    );
    api.fail("POST", "/api/appointments", 409, { title: "Conflict" });

    await page.goto("/doctors");
    await page.getByRole("button", { name: "Book appointment" }).click();
    const picker = page.getByRole("dialog", { name: "Pick a time slot" });
    await picker.getByRole("button", { name: "10:00 AM" }).click();
    await picker.getByRole("button", { name: "Continue" }).click();
    const details = page.getByRole("dialog", {
      name: "Confirm your appointment",
    });
    await details.getByRole("button", { name: "Book appointment" }).click();

    await expect(details.getByRole("alert")).toHaveText(
      "That time was just taken — pick another slot",
    );
  });

  test("a signed-out visitor is sent to sign in first", async ({ page }) => {
    await page.route("**/auth/**", (route) => route.abort());

    await page.goto("/doctors");
    await page.getByRole("button", { name: "Book appointment" }).click();

    await expect(page).toHaveURL(/\/login\?next=%2Fdoctors/);
  });
});
