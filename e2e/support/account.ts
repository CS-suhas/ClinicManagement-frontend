import type { Locator, Page, Request } from "@playwright/test";
import type {
  AdminDashboardSection,
  AppointmentListResponse,
  ClinicAdminDashboardSection,
  DoctorDashboardSection,
  MeDashboardResponse,
  PatientDashboardSection,
  PatientRecentDecision,
} from "@/lib/api";

export const REALM = "clinic";
export const CLIENT_ID = "clinic-spa";

export function buildDashboard(
  overrides: Partial<MeDashboardResponse> = {},
): MeDashboardResponse {
  return {
    admin: null,
    clinicAdmin: null,
    doctor: null,
    patient: null,
    ...overrides,
  };
}

export function buildAdminSection(
  overrides: Partial<AdminDashboardSection> = {},
): AdminDashboardSection {
  return {
    clinicCount: 4,
    providerCount: 12,
    patientCount: 230,
    pendingProviderVerificationCount: 3,
    todayAppointmentCount: 17,
    ...overrides,
  };
}

export function buildClinicAdminSection(
  overrides: Partial<ClinicAdminDashboardSection> = {},
): ClinicAdminDashboardSection {
  return {
    clinicCount: 1,
    providerCount: 6,
    patientCount: 80,
    pendingProviderVerificationCount: 2,
    todayAppointmentCount: 9,
    ...overrides,
  };
}

export function buildAppointment(
  overrides: Partial<AppointmentListResponse> = {},
): AppointmentListResponse {
  return {
    id: "appointment-1",
    patientId: "patient-1",
    patientName: "Ada Silva",
    providerId: "provider-1",
    providerName: "Nimal Perera",
    providerSpecialty: "General Practice",
    clinicId: "clinic-1",
    clinicName: "Central Clinic",
    appointmentDateTime: "2026-12-10T05:00:00Z",
    reasonForVisit: null,
    status: "CONFIRMED",
    patientAllergyCount: 0,
    patientHighestAllergySeverity: null,
    createdAtUtc: "2026-12-01T00:00:00Z",
    statusChangedAtUtc: "2026-12-01T00:00:00Z",
    ...overrides,
  };
}

export function buildDoctorSection(
  overrides: Partial<DoctorDashboardSection> = {},
): DoctorDashboardSection {
  return {
    todayAppointmentCount: 5,
    weekAppointmentCount: 21,
    distinctPatientCount: 64,
    nextAppointment: null,
    pendingRequestCount: 2,
    ...overrides,
  };
}

export function buildPatientSection(
  overrides: Partial<PatientDashboardSection> = {},
): PatientDashboardSection {
  return {
    nextAppointment: null,
    upcomingAppointmentCount: 0,
    recentDecisions: [],
    ...overrides,
  };
}

export function buildDecision(
  overrides: Partial<PatientRecentDecision> = {},
): PatientRecentDecision {
  return {
    appointmentId: "appointment-9",
    status: "DECLINED",
    decidedAtUtc: "2026-12-09T03:00:00Z",
    providerName: "Kamala Fernando",
    ...overrides,
  };
}

export function fieldError(page: Page, label: string): Locator {
  return page
    .getByLabel(label, { exact: true })
    .locator("xpath=ancestor::div[label][1]")
    .getByRole("alert");
}

function base64Url(value: unknown): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

export function fakeIdToken(subject: string, issuer: string): string {
  return [
    base64Url({ alg: "none", typ: "JWT" }),
    base64Url({
      sub: subject,
      iss: issuer,
      aud: CLIENT_ID,
      iat: 0,
      exp: 4_102_444_800,
    }),
    "signature",
  ].join(".");
}

export function authorityFor(baseURL: string | undefined): string {
  const origin = new URL(baseURL ?? "http://localhost").origin;
  return `${origin}/auth/realms/${REALM}`;
}

export function oidcUserKey(baseURL: string | undefined): string {
  return `oidc.user:${authorityFor(baseURL)}:${CLIENT_ID}`;
}

export type TokenReply = { status?: number; body: Record<string, unknown> };

export type Keycloak = {
  authority: string;
  authorizePath: string;
  registrationsPath: string;
  endSessionPath: string;
  tokenRequests: URLSearchParams[];
  replyToToken: (reply: TokenReply) => void;
};

const KEYCLOAK_PAGE = "<!doctype html><title>Keycloak</title><h1>Keycloak</h1>";

export async function mockKeycloak(
  page: Page,
  baseURL: string | undefined,
): Promise<Keycloak> {
  const authority = authorityFor(baseURL);
  const protocol = `${authority}/protocol/openid-connect`;
  const tokenRequests: URLSearchParams[] = [];
  let tokenReply: TokenReply = {
    status: 400,
    body: { error: "invalid_grant" },
  };
  const keycloak: Keycloak = {
    authority,
    authorizePath: new URL(`${protocol}/auth`).pathname,
    registrationsPath: new URL(`${protocol}/registrations`).pathname,
    endSessionPath: new URL(`${protocol}/logout`).pathname,
    tokenRequests,
    replyToToken: (reply: TokenReply): void => {
      tokenReply = reply;
    },
  };

  function at(path: string): (url: URL) => boolean {
    const pathname = new URL(path).pathname;
    return (url: URL): boolean => url.pathname === pathname;
  }

  await page.route(
    at(`${authority}/.well-known/openid-configuration`),
    (route) =>
      route.fulfill({
        json: {
          issuer: authority,
          authorization_endpoint: `${protocol}/auth`,
          token_endpoint: `${protocol}/token`,
          end_session_endpoint: `${protocol}/logout`,
          userinfo_endpoint: `${protocol}/userinfo`,
          jwks_uri: `${protocol}/certs`,
        },
      }),
  );
  await page.route(at(`${protocol}/token`), (route, request: Request) => {
    tokenRequests.push(new URLSearchParams(request.postData() ?? ""));
    return route.fulfill({
      status: tokenReply.status ?? 200,
      json: tokenReply.body,
    });
  });
  for (const endpoint of ["auth", "registrations", "logout"])
    await page.route(at(`${protocol}/${endpoint}`), (route) =>
      route.fulfill({ contentType: "text/html", body: KEYCLOAK_PAGE }),
    );
  return keycloak;
}

export async function seedOidcUser(
  page: Page,
  baseURL: string | undefined,
  user: {
    subject: string;
    accessToken: string;
    refreshToken: string;
    expiresAt: number;
  },
): Promise<void> {
  const authority = authorityFor(baseURL);
  const value = JSON.stringify({
    access_token: user.accessToken,
    refresh_token: user.refreshToken,
    id_token: fakeIdToken(user.subject, authority),
    token_type: "Bearer",
    scope: "openid profile email",
    expires_at: user.expiresAt,
    profile: { sub: user.subject, iss: authority, aud: CLIENT_ID },
  });
  await page.addInitScript(
    ([key, stored]) => {
      if (window.sessionStorage.getItem("e2e-seeded")) return;
      window.sessionStorage.setItem("e2e-seeded", "1");
      window.localStorage.setItem(key, stored);
    },
    [oidcUserKey(baseURL), value] as const,
  );
}

export async function storedOidcUser(
  page: Page,
  baseURL: string | undefined,
): Promise<string | null> {
  return page.evaluate(
    (key) => window.localStorage.getItem(key),
    oidcUserKey(baseURL),
  );
}
