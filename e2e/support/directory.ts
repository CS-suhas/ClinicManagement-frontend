import type {
  AppointmentListResponse,
  ClinicResponse,
  ClinicSummaryResponse,
  MeDashboardResponse,
  PagedResponseOfProviderResponse,
  ProviderBusySlotsResponse,
  ProviderResponse,
  ProviderSummaryResponse,
} from "@/lib/api";
import { buildProvider } from "../fixtures";

export function buildDirectory(
  items: ProviderResponse[],
): PagedResponseOfProviderResponse {
  return { items, totalCount: items.length, page: 1, pageSize: 100 };
}

export function buildClinicResponse(
  overrides: Partial<ClinicResponse> = {},
): ClinicResponse {
  return {
    id: "clinic-1",
    name: "Central Clinic",
    address: "12 Main Street, Colombo",
    phoneNumber: "+94 11 234 5678",
    ...overrides,
  };
}

export function buildClinicSummary(
  overrides: Partial<ClinicSummaryResponse> = {},
): ClinicSummaryResponse {
  return {
    clinic: buildClinicResponse(),
    providerCount: 1,
    todayAppointmentCount: 4,
    topSpecialties: ["General Practice"],
    providers: [buildProvider()],
    ...overrides,
  };
}

export function buildProviderSummary(
  overrides: Partial<ProviderSummaryResponse> = {},
): ProviderSummaryResponse {
  return {
    provider: buildProvider(),
    clinic: buildClinicResponse(),
    nextAvailableStart: null,
    todayAppointmentCount: 0,
    ...overrides,
  };
}

export function buildBusySlots(
  providerId: string,
  date: string,
  busyStartTimes: string[] = [],
): ProviderBusySlotsResponse {
  return {
    providerId,
    date,
    appointmentDurationMinutes: 30,
    busyStartTimes,
  };
}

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

export function buildAppointmentListItem(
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
    appointmentDateTime: "2026-12-12T09:00:00+05:30",
    reasonForVisit: null,
    status: "CONFIRMED",
    patientAllergyCount: 0,
    patientHighestAllergySeverity: null,
    createdAtUtc: "2026-12-01T00:00:00Z",
    statusChangedAtUtc: "2026-12-01T00:00:00Z",
    ...overrides,
  };
}
