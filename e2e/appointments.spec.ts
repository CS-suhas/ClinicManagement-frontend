import type { Locator, Page } from "@playwright/test";
import type { CreatedResponse } from "@/lib/api";
import {
  buildMe,
  buildProvider,
  buildSettings,
  expect,
  test,
} from "./fixtures";
import type { MockApi, Reply } from "./mock-api";
import {
  type AppointmentStore,
  buildAppointment,
  mockAppointmentSearch,
  mockFormLookups,
} from "./support/appointments";

const NOW = new Date("2026-12-10T03:00:00Z");

const provider = buildProvider();

const doctor = buildMe({
  roles: ["doctor"],
  provider: {
    id: provider.id,
    clinicId: provider.clinicId,
    verificationStatus: "VERIFIED",
  },
});
const patientUser = buildMe({
  roles: ["patient"],
  patient: { id: "patient-1" },
});
const admin = buildMe({ roles: ["admin"] });

function createStore(...items: AppointmentStore["items"]): AppointmentStore {
  return { items };
}

function setStatus(
  store: AppointmentStore,
  id: string,
  status: AppointmentStore["items"][number]["status"],
): void {
  store.items = store.items.map((item) =>
    item.id === id ? { ...item, status } : item,
  );
}

function mockTransition(
  api: MockApi,
  store: AppointmentStore,
  action: "confirm" | "decline" | "cancel" | "complete",
  status: AppointmentStore["items"][number]["status"],
): void {
  api.respond(
    "POST",
    `/api/appointments/:id/${action}`,
    (_request, url): Reply => {
      const id = url.pathname.split("/")[3] ?? "";
      setStatus(store, id, status);
      return { status: 204 };
    },
  );
}

function toasts(page: Page): Locator {
  return page.getByRole("region", { name: "Notifications" });
}

async function pickOption(
  dialog: Locator,
  page: Page,
  field: string,
  option: string,
): Promise<void> {
  const trigger = dialog.getByRole("combobox", { name: field, exact: true });
  await expect(trigger).toBeEnabled();
  await trigger.click();
  await page.getByRole("option", { name: option }).click();
}

async function fillNewAppointment(page: Page): Promise<Locator> {
  await page.getByRole("button", { name: "New appointment" }).click();
  const dialog = page.getByRole("dialog", { name: "New appointment" });
  await pickOption(dialog, page, "Patient", "Ada Silva");
  await pickOption(dialog, page, "Clinic", "Central Clinic");
  await pickOption(dialog, page, "Provider", "Nimal Perera — General Practice");
  const when = dialog.getByLabel(/^Date & time/);
  await expect(when).toHaveValue("2026-12-10T09:00");
  await when.fill("2026-12-10T10:30");
  await dialog.getByLabel("Reason for visit (optional)").fill("Fever");
  return dialog;
}

test.beforeEach(async ({ page, api }) => {
  await page.clock.install({ time: NOW });
  await page.clock.resume();
  api.on("GET", "/api/appointment-settings", buildSettings());
});

test.describe("doctor schedule", { tag: "@tz" }, () => {
  test("shows the clinic's today with the pending inbox", async ({
    page,
    api,
    signInAs,
  }) => {
    const store = createStore(
      buildAppointment(),
      buildAppointment({
        id: "appointment-2",
        patientId: "patient-2",
        patientName: "Kamal Fernando",
        appointmentDateTime: "2026-12-10T11:00:00+05:30",
        reasonForVisit: "Back pain",
        status: "REQUESTED",
      }),
      buildAppointment({
        id: "appointment-3",
        patientId: "patient-3",
        patientName: "Nuwan Jayasuriya",
        appointmentDateTime: "2026-12-11T09:30:00+05:30",
      }),
    );
    mockAppointmentSearch(api, store);
    await signInAs(doctor);

    await page.goto("/appointments");

    await expect(page.getByText("December 10, 2026")).toBeVisible();
    await expect(
      page.getByRole("button", {
        name: "Accepted visit with Ada Silva, show details",
      }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", {
        name: "Pending visit with Kamal Fernando, show details",
      }),
    ).toBeVisible();
    await expect(page.getByText("Nuwan Jayasuriya")).toBeHidden();

    const request = page
      .getByRole("listitem")
      .filter({ hasText: "Kamal Fernando" });
    await expect(request).toContainText("11:00 am – 11:30 am");
    await expect(request).toContainText("Back pain");

    const ranges = api
      .callsTo("GET", "/api/appointments/search")
      .filter((call) => call.search.get("Status") === null);
    expect(ranges[0]?.search.get("ProviderId")).toBe(provider.id);
    expect(ranges[0]?.search.get("From")).toBe("2026-12-10T00:00:00+05:30");
    expect(ranges[0]?.search.get("To")).toBe("2026-12-11T00:00:00+05:30");
    const inbox = api
      .callsTo("GET", "/api/appointments/search")
      .find((call) => call.search.get("Status") === "REQUESTED");
    expect(inbox?.search.get("From")).toBe("2026-12-10T00:00:00+05:30");
  });

  test("moves to the next clinic day", async ({ page, api, signInAs }) => {
    const store = createStore(
      buildAppointment(),
      buildAppointment({
        id: "appointment-3",
        patientId: "patient-3",
        patientName: "Nuwan Jayasuriya",
        appointmentDateTime: "2026-12-11T09:30:00+05:30",
      }),
    );
    mockAppointmentSearch(api, store);
    await signInAs(doctor);

    await page.goto("/appointments");
    await expect(page.getByText("December 10, 2026")).toBeVisible();
    await page.getByRole("button", { name: "Next" }).click();

    await expect(page).toHaveURL(/date=2026-12-11/);
    await expect(page.getByText("December 11, 2026")).toBeVisible();
    await expect(
      page.getByRole("button", {
        name: "Accepted visit with Nuwan Jayasuriya, show details",
      }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", {
        name: "Accepted visit with Ada Silva, show details",
      }),
    ).toBeHidden();
    const froms = api
      .callsTo("GET", "/api/appointments/search")
      .map((call) => call.search.get("From"));
    expect(froms).toContain("2026-12-11T00:00:00+05:30");
  });

  test("accepts a pending request", async ({ page, api, signInAs }) => {
    const store = createStore(
      buildAppointment({
        id: "appointment-2",
        patientId: "patient-2",
        patientName: "Kamal Fernando",
        appointmentDateTime: "2026-12-10T11:00:00+05:30",
        status: "REQUESTED",
      }),
    );
    mockAppointmentSearch(api, store);
    mockTransition(api, store, "confirm", "CONFIRMED");
    await signInAs(doctor);

    await page.goto("/appointments");
    await page
      .getByRole("listitem")
      .filter({ hasText: "Kamal Fernando" })
      .getByRole("button", { name: "Accept" })
      .click();

    const confirm = page.getByRole("alertdialog", {
      name: "Accept this request?",
    });
    await expect(confirm).toContainText("Kamal Fernando · 11:00 am – 11:30 am");
    await confirm.getByRole("button", { name: "Accept" }).click();

    await expect(toasts(page)).toContainText("Appointment accepted");
    await expect(
      page.getByText("No requests are waiting for you."),
    ).toBeVisible();
    await expect(
      page.getByRole("button", {
        name: "Accepted visit with Kamal Fernando, show details",
      }),
    ).toBeVisible();
    expect(
      api.callsTo("POST", "/api/appointments/appointment-2/confirm"),
    ).toHaveLength(1);
  });

  test("reports a request that can no longer be rejected", async ({
    page,
    api,
    signInAs,
  }) => {
    const store = createStore(
      buildAppointment({
        id: "appointment-2",
        patientId: "patient-2",
        patientName: "Kamal Fernando",
        appointmentDateTime: "2026-12-10T11:00:00+05:30",
        status: "REQUESTED",
      }),
    );
    mockAppointmentSearch(api, store);
    api.fail("POST", "/api/appointments/:id/decline", 409, {
      title: "The appointment is no longer pending.",
    });
    await signInAs(doctor);

    await page.goto("/appointments");
    await page
      .getByRole("listitem")
      .filter({ hasText: "Kamal Fernando" })
      .getByRole("button", { name: "Reject" })
      .click();
    await page
      .getByRole("alertdialog", { name: "Reject this request?" })
      .getByRole("button", { name: "Reject" })
      .click();

    await expect(toasts(page).getByRole("alert")).toHaveText(
      "Could not reject appointment: The appointment is no longer pending.",
    );
    await expect(
      page.getByRole("listitem").filter({ hasText: "Kamal Fernando" }),
    ).toBeVisible();
  });
});

test.describe("patient visits", { tag: "@tz" }, () => {
  test("shows the month and cancels a visit", async ({
    page,
    api,
    signInAs,
  }) => {
    const store = createStore(
      buildAppointment(),
      buildAppointment({
        id: "appointment-4",
        appointmentDateTime: "2026-12-18T09:00:00+05:30",
        status: "REQUESTED",
      }),
    );
    mockAppointmentSearch(api, store);
    mockTransition(api, store, "cancel", "CANCELLED");
    await signInAs(patientUser);

    await page.goto("/appointments");

    await expect(
      page.getByText("December 2026", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "2026-12-18, 1 visit" }),
    ).toBeVisible();
    const visits = page.getByLabel("Visits on Thu, Dec 10");
    await expect(visits).toContainText("10:00 am – 10:30 am");
    await expect(visits).toContainText("Persistent cough");
    const [range] = api.callsTo("GET", "/api/appointments/search");
    expect(range?.search.get("PatientId")).toBe("patient-1");
    expect(range?.search.get("From")).toBe("2026-11-30T00:00:00+05:30");
    expect(range?.search.get("To")).toBe("2027-01-11T00:00:00+05:30");

    const pillLabel =
      "Accepted visit at 10:00 am with Nimal Perera, show details";
    await page.getByRole("button", { name: pillLabel }).click();
    await page
      .getByRole("dialog", { name: pillLabel })
      .getByRole("button", { name: "Cancel visit" })
      .click();
    await page
      .getByRole("alertdialog", { name: "Cancel this visit?" })
      .getByRole("button", { name: "Cancel visit" })
      .click();

    await expect(toasts(page)).toContainText("Appointment cancelled");
    await expect(
      page.getByRole("button", {
        name: "Cancelled visit at 10:00 am with Nimal Perera, show details",
      }),
    ).toBeVisible();
    expect(
      api.callsTo("POST", "/api/appointments/appointment-1/cancel"),
    ).toHaveLength(1);
  });
});

test.describe("staff appointment management", { tag: "@tz" }, () => {
  test.beforeEach(({ api }) => {
    api.on("GET", "/api/providers", [provider]);
    mockFormLookups(api);
  });

  test("an admin creates an appointment", async ({ page, api, signInAs }) => {
    const store = createStore();
    mockAppointmentSearch(api, store);
    api.respond("POST", "/api/appointments", (request): Reply => {
      const body = request.postDataJSON() as {
        id: string;
        appointmentDateTime: string;
      };
      store.items.push(
        buildAppointment({
          id: body.id,
          appointmentDateTime: body.appointmentDateTime,
          reasonForVisit: "Fever",
        }),
      );
      return { status: 201, body: { id: body.id } satisfies CreatedResponse };
    });
    await signInAs(admin);

    await page.goto("/appointments");
    await expect(page.getByText("Nimal Perera")).toBeVisible();
    const dialog = await fillNewAppointment(page);
    await dialog.getByRole("button", { name: "Create appointment" }).click();

    await expect(dialog).toBeHidden();
    await expect(
      page.getByRole("button", {
        name: "Accepted visit with Ada Silva, show details",
      }),
    ).toBeVisible();
    const [created] = api.callsTo("POST", "/api/appointments");
    expect(created?.body).toMatchObject({
      id: expect.any(String),
      patientId: "patient-1",
      providerId: provider.id,
      appointmentDateTime: "2026-12-10T10:30:00+05:30",
      reasonForVisit: "Fever",
    });
  });

  test("shows the server's field error on the date input", async ({
    page,
    api,
    signInAs,
  }) => {
    mockAppointmentSearch(api, createStore());
    api.fail("POST", "/api/appointments", 400, {
      title: "One or more validation errors occurred.",
      errors: {
        AppointmentDateTime: ["The doctor is already booked at this time."],
      },
    });
    await signInAs(admin);

    await page.goto("/appointments");
    const dialog = await fillNewAppointment(page);
    await dialog.getByRole("button", { name: "Create appointment" }).click();

    await expect(dialog.getByRole("alert")).toHaveText(
      "The doctor is already booked at this time.",
    );
    await expect(dialog.getByLabel(/^Date & time/)).toHaveValue(
      "2026-12-10T10:30",
    );
  });

  test("an admin reschedules an appointment", async ({
    page,
    api,
    signInAs,
  }) => {
    const store = createStore(buildAppointment());
    mockAppointmentSearch(api, store);
    api.respond("PUT", "/api/appointments/:id", (request): Reply => {
      const body = request.postDataJSON() as {
        appointmentDateTime: string;
        reasonForVisit: string;
      };
      store.items = store.items.map((item) => ({
        ...item,
        appointmentDateTime: body.appointmentDateTime,
        reasonForVisit: body.reasonForVisit,
      }));
      return { status: 204 };
    });
    await signInAs(admin);

    await page.goto("/appointments");
    const chip = "Accepted visit with Ada Silva, show details";
    await page.getByRole("button", { name: chip }).click();
    await page
      .getByRole("dialog", { name: chip })
      .getByRole("button", { name: "Edit" })
      .click();

    const dialog = page.getByRole("dialog", { name: "Edit appointment" });
    await expect(
      dialog.getByRole("combobox", { name: "Provider", exact: true }),
    ).toHaveText("Nimal Perera — General Practice");
    const when = dialog.getByLabel(/^Date & time/);
    await expect(when).toHaveValue("2026-12-10T10:00");
    await when.fill("2026-12-10T11:00");
    await dialog.getByLabel("Reason for visit (optional)").fill("Follow-up");
    await dialog.getByRole("button", { name: "Save changes" }).click();

    await expect(dialog).toBeHidden();
    const [update] = api.callsTo("PUT", "/api/appointments/appointment-1");
    expect(update?.body).toEqual({
      id: "appointment-1",
      patientId: "patient-1",
      providerId: provider.id,
      appointmentDateTime: "2026-12-10T11:00:00+05:30",
      reasonForVisit: "Follow-up",
    });
    await expect(
      page.getByTitle("11:00 am – 11:30 am · Ada Silva"),
    ).toBeVisible();
  });

  test("an admin deletes an appointment", async ({ page, api, signInAs }) => {
    const store = createStore(buildAppointment());
    mockAppointmentSearch(api, store);
    api.respond("DELETE", "/api/appointments/:id", (): Reply => {
      store.items = [];
      return { status: 204 };
    });
    await signInAs(admin);

    await page.goto("/appointments");
    const chip = "Accepted visit with Ada Silva, show details";
    await page.getByRole("button", { name: chip }).click();
    await page
      .getByRole("dialog", { name: chip })
      .getByRole("button", { name: "Edit" })
      .click();
    await page
      .getByRole("dialog", { name: "Edit appointment" })
      .getByRole("button", { name: "Delete appointment" })
      .click();

    const confirm = page.getByRole("alertdialog", {
      name: "Delete appointment?",
    });
    await expect(confirm).toContainText(
      "The appointment for Ada Silva on Dec 10, 2026, 10:00 AM will be permanently removed.",
    );
    await confirm.getByRole("button", { name: "Delete" }).click();

    await expect(page.getByRole("button", { name: chip })).toBeHidden();
    expect(
      api.callsTo("DELETE", "/api/appointments/appointment-1"),
    ).toHaveLength(1);
  });
});

test("a doctor with no appointments sees the empty states", async ({
  page,
  api,
  signInAs,
}) => {
  mockAppointmentSearch(api, createStore());
  await signInAs(doctor);

  await page.goto("/appointments?view=list");

  await expect(page.getByText("No appointments in this period.")).toBeVisible();
  await expect(
    page.getByText("No requests are waiting for you."),
  ).toBeVisible();
});
