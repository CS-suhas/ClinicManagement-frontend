import type { Page } from "@playwright/test";
import type { MeResponse } from "@/lib/api";
import { buildClinic, buildMe, expect, test } from "./fixtures";
import type { MockApi, Reply } from "./mock-api";
import { buildDashboard, fieldError } from "./support/account";

const NOW = new Date("2026-12-10T03:00:00Z");

const newcomer = buildMe({ subject: "user-9", displayName: "Ada Silva" });

const patientDetails = {
  dateOfBirth: "1990-04-12",
  phoneNumber: "+94 77 123 4567",
  email: "ada@example.com",
};

function serveMe(
  api: MockApi,
  initial: MeResponse,
): (next: MeResponse) => void {
  let current = initial;
  api.respond("GET", "/api/me", (): Reply => ({ body: current }));
  return (next: MeResponse): void => {
    current = next;
  };
}

async function fillPatientDetails(page: Page): Promise<void> {
  await page.getByLabel("Date of birth").fill(patientDetails.dateOfBirth);
  await page.getByLabel("Phone number").fill(patientDetails.phoneNumber);
  await page.getByLabel("Email").fill(patientDetails.email);
}

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: NOW });
  await page.clock.resume();
});

test.describe("patient onboarding", () => {
  test("a new user creates a patient profile and returns to the page they wanted", async ({
    page,
    api,
    signInAs,
  }) => {
    await signInAs(newcomer);
    const setMe = serveMe(api, newcomer);
    api.respond("POST", "/api/me/patient", (): Reply => {
      setMe(
        buildMe({
          ...newcomer,
          roles: ["patient"],
          patient: { id: "patient-9" },
        }),
      );
      return { status: 201, body: { id: "patient-9" } };
    });
    api.on("GET", "/api/me/dashboard", buildDashboard());

    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/onboarding\?next=%2Fdashboard$/);
    await expect(page.getByRole("button", { name: "Continue" })).toBeDisabled();
    await page.getByRole("radio", { name: /I am a patient/ }).click();
    await page.getByRole("button", { name: "Continue" }).click();

    await expect(
      page.getByRole("heading", { name: "Create your patient profile" }),
    ).toBeVisible();
    await expect(page.getByLabel("First name")).toHaveValue("Ada");
    await expect(page.getByLabel("Last name")).toHaveValue("Silva");
    await fillPatientDetails(page);
    await page.getByRole("button", { name: "Create my profile" }).click();

    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByText("Profile created")).toBeVisible();
    const [created] = api.callsTo("POST", "/api/me/patient");
    expect(created.body).toEqual({
      id: expect.any(String),
      firstName: "Ada",
      lastName: "Silva",
      ...patientDetails,
    });
  });

  test("invalid details are flagged without calling the API", async ({
    page,
    api,
    signInAs,
  }) => {
    await signInAs(newcomer);

    await page.goto("/onboarding?as=patient");
    await page.getByLabel("First name").fill("");
    await page.getByLabel("Date of birth").fill("2027-01-01");
    await page.getByLabel("Phone number").fill("call me");
    await page.getByLabel("Email").fill("ada-at-example");
    await page.getByRole("button", { name: "Create my profile" }).click();

    await expect(fieldError(page, "First name")).toHaveText(
      "First name is required",
    );
    await expect(fieldError(page, "Date of birth")).toHaveText(
      "Date of birth cannot be in the future",
    );
    await expect(fieldError(page, "Phone number")).toHaveText(
      "Invalid phone number",
    );
    await expect(fieldError(page, "Email")).toHaveText("Invalid email");
    await expect(fieldError(page, "Last name")).toHaveCount(0);
    expect(api.callsTo("POST", "/api/me/patient")).toEqual([]);
  });

  test("server validation errors appear under the matching field", async ({
    page,
    api,
    signInAs,
  }) => {
    await signInAs(newcomer);
    api.fail("POST", "/api/me/patient", 400, {
      title: "One or more validation errors occurred.",
      errors: { Email: ["That email already belongs to another patient."] },
    });

    await page.goto("/onboarding/patient?next=%2Fappointments");
    await expect(page).toHaveURL(
      /\/onboarding\?as=patient&next=%2Fappointments$/,
    );
    await fillPatientDetails(page);
    await page.getByRole("button", { name: "Create my profile" }).click();

    await expect(fieldError(page, "Email")).toHaveText(
      "That email already belongs to another patient.",
    );
    await expect(fieldError(page, "Phone number")).toHaveCount(0);
    await expect(
      page.getByRole("heading", { name: "Create your patient profile" }),
    ).toBeVisible();
  });
});

test.describe("doctor onboarding", () => {
  test("a new user applies as a doctor and waits for approval", async ({
    page,
    api,
    signInAs,
  }) => {
    await signInAs(newcomer);
    const setMe = serveMe(api, newcomer);
    const clinic = buildClinic();
    api
      .on("GET", "/api/clinics/search", {
        items: [clinic],
        totalCount: 1,
        page: 1,
        pageSize: 100,
      })
      .respond("POST", "/api/providers/register", (): Reply => {
        setMe(
          buildMe({
            ...newcomer,
            provider: {
              id: "provider-9",
              clinicId: clinic.id,
              verificationStatus: "PENDING",
            },
          }),
        );
        return { status: 201, body: { id: "provider-9" } };
      });

    await page.goto("/onboarding");
    await page.getByRole("radio", { name: /I am a doctor/ }).click();
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(
      page.getByRole("heading", { name: "Register as a doctor" }),
    ).toBeVisible();
    await page.getByRole("combobox", { name: "Clinic" }).click();
    await page.getByRole("option", { name: clinic.name }).click();
    await page.getByLabel("Specialty").fill("Cardiology");
    await page.getByLabel("Consultation fee (optional)").fill("3000");
    await page.getByRole("button", { name: "Submit for review" }).click();

    await expect(
      page.getByRole("heading", { name: "Waiting for approval" }),
    ).toBeVisible();
    await expect(
      page.getByText("Application submitted. An administrator will review it."),
    ).toBeVisible();
    const [registration] = api.callsTo("POST", "/api/providers/register");
    expect(registration.body).toEqual({
      id: expect.any(String),
      clinicId: clinic.id,
      firstName: "Ada",
      lastName: "Silva",
      specialty: "Cardiology",
      fee: 3000,
    });
  });

  test("an approved doctor is let through after checking their status", async ({
    page,
    api,
    signInAs,
  }) => {
    const pending = buildMe({
      ...newcomer,
      provider: {
        id: "provider-9",
        clinicId: "clinic-1",
        verificationStatus: "PENDING",
      },
    });
    await signInAs(pending);
    const setMe = serveMe(api, pending);

    await page.goto("/onboarding?next=%2Fappointments");
    await expect(
      page.getByRole("heading", { name: "Waiting for approval" }),
    ).toBeVisible();
    setMe(
      buildMe({
        ...newcomer,
        roles: ["doctor"],
        provider: {
          id: "provider-9",
          clinicId: "clinic-1",
          verificationStatus: "VERIFIED",
        },
      }),
    );
    await page.getByRole("button", { name: "Check status" }).click();

    await expect(
      page.getByRole("heading", { name: "You are all set" }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Continue" })).toHaveAttribute(
      "href",
      "/appointments",
    );
  });
});
