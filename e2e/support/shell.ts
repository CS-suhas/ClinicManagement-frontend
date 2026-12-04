import type { Role } from "@/features/auth/schemas";
import type {
  AppointmentListResponse,
  ClinicResponse,
  ClinicSummaryResponse,
  MeDashboardResponse,
  MeResponse,
  PatientSummaryResponse,
  SearchResponse,
} from "@/lib/api";
import {
  buildClinic,
  buildMe,
  buildPatient,
  buildProvider,
  buildSettings,
} from "../fixtures";
import type { MockApi } from "../mock-api";

export const clinic = buildClinic();
export const provider = buildProvider();
export const patient = buildPatient();

export const USERS: Record<Role, MeResponse> = {
  admin: buildMe({
    subject: "admin-1",
    roles: ["admin"],
    displayName: "Ari Admin",
  }),
  doctor: buildMe({
    subject: "doctor-1",
    roles: ["doctor"],
    displayName: "Nimal Perera",
    provider: {
      id: provider.id,
      clinicId: clinic.id,
      verificationStatus: "VERIFIED",
    },
  }),
  patient: buildMe({
    subject: "patient-1",
    roles: ["patient"],
    displayName: "Ada Silva",
    patient: { id: patient.id },
  }),
  clinicadmin: buildMe({
    subject: "clinicadmin-1",
    roles: ["clinicadmin"],
    displayName: "Cara Manager",
    clinicAdminOf: [clinic.id],
  }),
};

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

export function buildSearch(
  overrides: Partial<SearchResponse> = {},
): SearchResponse {
  return { patients: [], providers: [], clinics: [], ...overrides };
}

export function buildAppointment(
  overrides: Partial<AppointmentListResponse> = {},
): AppointmentListResponse {
  return {
    id: "appointment-1",
    patientId: patient.id,
    patientName: `${patient.firstName} ${patient.lastName}`,
    providerId: provider.id,
    providerName: `${provider.firstName} ${provider.lastName}`,
    providerSpecialty: provider.specialty,
    clinicId: clinic.id,
    clinicName: clinic.name,
    appointmentDateTime: "2026-12-01T10:00:00+05:30",
    reasonForVisit: null,
    status: "COMPLETED",
    patientAllergyCount: 0,
    patientHighestAllergySeverity: null,
    createdAtUtc: "2026-11-20T04:00:00Z",
    statusChangedAtUtc: "2026-12-01T05:00:00Z",
    ...overrides,
  };
}

export type Paged<T> = {
  items: T[];
  totalCount: number;
  page: number;
  pageSize: number;
};

export function pageOf<T>(items: T[]): Paged<T> {
  return { items, totalCount: items.length, page: 1, pageSize: 20 };
}

function emptyPage(): Paged<never> {
  return pageOf<never>([]);
}

export function mockEmptyPages(api: MockApi): MockApi {
  const clinicDetail: ClinicResponse = {
    id: clinic.id,
    name: clinic.name,
    address: clinic.address,
    phoneNumber: clinic.phoneNumber,
  };
  const clinicSummary: ClinicSummaryResponse = {
    clinic: clinicDetail,
    providerCount: 0,
    todayAppointmentCount: 0,
    topSpecialties: [],
    providers: [],
  };
  const patientSummary: PatientSummaryResponse = {
    patient: {
      id: patient.id,
      firstName: patient.firstName,
      lastName: patient.lastName,
      dateOfBirth: patient.dateOfBirth ?? "",
      email: patient.email ?? "",
      phoneNumber: patient.phoneNumber ?? "",
    },
    allergies: [],
    lastVisit: null,
    nextVisit: null,
    counts: {
      total: 0,
      requested: 0,
      confirmed: 0,
      completed: 0,
      cancelled: 0,
      declined: 0,
    },
    recent: [],
  };
  return api
    .on("GET", "/api/clinics/:id", clinicDetail)
    .on("GET", "/api/providers/:id", provider)
    .on("GET", "/api/patients/:id", patient)
    .on("GET", "/api/clinics", [])
    .on("GET", "/api/clinics/search", emptyPage())
    .on("GET", "/api/clinics/:id/summary", clinicSummary)
    .on("GET", "/api/clinics/:id/providers", [])
    .on("GET", "/api/providers", [])
    .on("GET", "/api/providers/search", emptyPage())
    .on("GET", "/api/providers/directory", emptyPage())
    .on("GET", "/api/providers/:id/patients", emptyPage())
    .on("GET", "/api/patients/search", emptyPage())
    .on("GET", "/api/patients/:id/summary", patientSummary)
    .on("GET", "/api/allergy-types/search", emptyPage())
    .on("GET", "/api/appointments/search", emptyPage())
    .on("GET", "/api/appointment-settings", buildSettings());
}
