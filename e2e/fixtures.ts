import { test as base, expect } from "@playwright/test";
import type {
  AppointmentSettingsResponse,
  ClinicListItemResponse,
  MeDashboardResponse,
  MeResponse,
  PatientResponse,
  ProviderResponse,
} from "@/lib/api";
import { MockApi } from "./mock-api";

const REALM = "clinic";
const CLIENT_ID = "clinic-spa";
const FAR_FUTURE_SECONDS = 4_102_444_800;

export function buildMe(overrides: Partial<MeResponse> = {}): MeResponse {
  return {
    subject: "user-1",
    roles: [],
    patient: null,
    provider: null,
    displayName: "Test User",
    clinicAdminOf: [],
    ...overrides,
  };
}

export function buildClinic(
  overrides: Partial<ClinicListItemResponse> = {},
): ClinicListItemResponse {
  return {
    id: "clinic-1",
    name: "Central Clinic",
    address: "12 Main Street, Colombo",
    phoneNumber: "+94 11 234 5678",
    providerCount: 1,
    ...overrides,
  };
}

export function buildProvider(
  overrides: Partial<ProviderResponse> = {},
): ProviderResponse {
  return {
    id: "provider-1",
    clinicId: "clinic-1",
    firstName: "Nimal",
    lastName: "Perera",
    specialty: "General Practice",
    verificationStatus: "VERIFIED",
    fee: 2500,
    gender: null,
    clinicName: "Central Clinic",
    ...overrides,
  };
}

export function buildPatient(
  overrides: Partial<PatientResponse> = {},
): PatientResponse {
  return {
    id: "patient-1",
    firstName: "Ada",
    lastName: "Silva",
    dateOfBirth: "1990-04-12",
    phoneNumber: "+94 77 123 4567",
    email: "ada@example.com",
    ...overrides,
  };
}

export function buildSettings(
  overrides: Partial<AppointmentSettingsResponse> = {},
): AppointmentSettingsResponse {
  return {
    appointmentDurationMinutes: 30,
    clinicOpeningTime: "09:00:00",
    clinicClosingTime: "12:00:00",
    clinicTimeZone: "Asia/Colombo",
    ...overrides,
  };
}

function storedOidcUser(subject: string, authority: string): string {
  return JSON.stringify({
    access_token: "e2e-access-token",
    refresh_token: "e2e-refresh-token",
    id_token: "e2e-id-token",
    token_type: "Bearer",
    scope: "openid profile email",
    expires_at: FAR_FUTURE_SECONDS,
    profile: {
      sub: subject,
      iss: authority,
      aud: CLIENT_ID,
      exp: FAR_FUTURE_SECONDS,
      iat: 0,
    },
  });
}

type Fixtures = {
  api: MockApi;
  signInAs: (me: MeResponse) => Promise<void>;
};

export const test = base.extend<Fixtures>({
  api: async ({ page }, use) => {
    await page.route("**/runtime-config", (route) =>
      route.fulfill({
        json: {
          keycloak: { url: null, realm: REALM, clientId: CLIENT_ID },
          publicAccess: { doctors: true },
        },
      }),
    );
    const api = new MockApi();
    await api.attach(page);
    await use(api);
    expect(api.unhandled, "API calls with no mock").toEqual([]);
  },
  signInAs: async ({ page, api, baseURL }, use) => {
    await use(async (me) => {
      const origin = new URL(baseURL ?? "http://localhost").origin;
      const authority = `${origin}/auth/realms/${REALM}`;
      await page.addInitScript(
        ([key, value]) => window.localStorage.setItem(key, value),
        [
          `oidc.user:${authority}:${CLIENT_ID}`,
          storedOidcUser(me.subject ?? "user-1", authority),
        ] as const,
      );
      api.on("GET", "/api/me", me).on("GET", "/api/me/dashboard", {
        admin: null,
        clinicAdmin: null,
        doctor: null,
        patient: null,
      } satisfies MeDashboardResponse);
    });
  },
});

export { expect };
