import { buildMe, buildProvider, expect, test } from "./fixtures";
import { buildClinicSummary } from "./support/appointments";

const provider = buildProvider({ clinicId: "clinic-7" });

const doctor = buildMe({
  roles: ["doctor"],
  provider: {
    id: provider.id,
    clinicId: provider.clinicId,
    verificationStatus: "VERIFIED",
  },
});

test("a doctor sees the clinic they practise at", async ({
  page,
  api,
  signInAs,
}) => {
  api.on("GET", "/api/providers/:id", provider).on(
    "GET",
    "/api/clinics/:id/summary",
    buildClinicSummary({
      clinic: {
        id: "clinic-7",
        name: "Harbour Medical Centre",
        address: "4 Marine Drive, Galle",
        phoneNumber: "+94 91 222 3344",
      },
      providerCount: 3,
    }),
  );
  await signInAs(doctor);

  await page.goto("/my-clinic");

  await expect(page.getByRole("heading", { name: "My clinic" })).toBeVisible();
  await expect(page.getByText("Harbour Medical Centre")).toBeVisible();
  await expect(page.getByText("4 Marine Drive, Galle")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "+94 91 222 3344" }),
  ).toHaveAttribute("href", "tel:+94 91 222 3344");
  await expect(page.getByText("3 verified doctors")).toBeVisible();
  await expect(page.getByRole("link", { name: "View clinic" })).toHaveAttribute(
    "href",
    "/clinics/clinic-7",
  );
  expect(api.callsTo("GET", `/api/providers/${provider.id}`)).toHaveLength(1);
  expect(api.callsTo("GET", "/api/clinics/clinic-7/summary")).toHaveLength(1);
});

test("uses singular wording for a one-doctor clinic", async ({
  page,
  api,
  signInAs,
}) => {
  api
    .on("GET", "/api/providers/:id", provider)
    .on(
      "GET",
      "/api/clinics/:id/summary",
      buildClinicSummary({ providerCount: 1 }),
    );
  await signInAs(doctor);

  await page.goto("/my-clinic");

  await expect(
    page.getByText("1 verified doctor", { exact: true }),
  ).toBeVisible();
});

test("falls back to a generic name when the clinic summary is hidden", async ({
  page,
  api,
  signInAs,
}) => {
  api
    .on("GET", "/api/providers/:id", provider)
    .fail("GET", "/api/clinics/:id/summary", 403);
  await signInAs(doctor);

  await page.goto("/my-clinic");

  await expect(page.getByText("Your clinic")).toBeVisible();
  await expect(page.getByRole("link", { name: "View clinic" })).toHaveAttribute(
    "href",
    "/clinics/clinic-7",
  );
});

test("shows an error and recovers on retry", async ({
  page,
  api,
  signInAs,
}) => {
  api
    .fail("GET", "/api/providers/:id", 404, {
      title: "Provider not found.",
    })
    .on("GET", "/api/clinics/:id/summary", buildClinicSummary());
  await signInAs(doctor);

  await page.goto("/my-clinic");

  await expect(page.getByText("Provider not found.")).toBeVisible();
  api.on("GET", "/api/providers/:id", provider);
  await page.getByRole("button", { name: "Retry" }).click();

  await expect(page.getByText("Central Clinic")).toBeVisible();
});

test("a doctor without a provider profile sees no clinic", async ({
  page,
  api,
  signInAs,
}) => {
  await signInAs(buildMe({ roles: ["doctor"] }));

  await page.goto("/my-clinic");

  await expect(page.getByRole("heading", { name: "My clinic" })).toBeVisible();
  await expect(page.getByRole("link", { name: "View clinic" })).toHaveCount(0);
  expect(api.callsTo("GET", "/api/providers/:id")).toHaveLength(0);
});
