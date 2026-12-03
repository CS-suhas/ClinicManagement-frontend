import type {
  AppointmentListResponse,
  AppointmentSettingsResponse,
  ProviderResponse,
} from "@/lib/api";

export type Paged<T> = {
  items: T[];
  totalCount: number;
  page: number;
  pageSize: number;
};

export function paged<T>(
  items: T[],
  totalCount: number = items.length,
  page = 1,
): Paged<T> {
  return { items, totalCount, page, pageSize: items.length };
}

export function pageParam(request: Request): number {
  return Number(new URL(request.url).searchParams.get("Page"));
}

export function buildProvider(
  overrides: Partial<ProviderResponse> = {},
): ProviderResponse {
  return {
    id: "provider-1",
    clinicId: "clinic-1",
    firstName: "Ann",
    lastName: "Perera",
    specialty: "Cardiology",
    verificationStatus: "VERIFIED",
    fee: 2500,
    gender: null,
    clinicName: "Central",
    ...overrides,
  };
}

export function buildAppointment(
  overrides: Partial<AppointmentListResponse> = {},
): AppointmentListResponse {
  return {
    id: "appointment-1",
    patientId: "patient-1",
    patientName: "Sam Silva",
    providerId: "provider-1",
    providerName: "Ann Perera",
    providerSpecialty: "Cardiology",
    clinicId: "clinic-1",
    clinicName: "Central",
    appointmentDateTime: "2026-03-10T09:00:00+05:30",
    reasonForVisit: null,
    status: "CONFIRMED",
    patientAllergyCount: 0,
    patientHighestAllergySeverity: null,
    createdAtUtc: "2026-03-01T00:00:00Z",
    statusChangedAtUtc: "2026-03-01T00:00:00Z",
    ...overrides,
  };
}

export function buildAppointmentSettings(
  overrides: Partial<AppointmentSettingsResponse> = {},
): AppointmentSettingsResponse {
  return {
    appointmentDurationMinutes: 30,
    clinicOpeningTime: "09:00",
    clinicClosingTime: "11:00",
    clinicTimeZone: "Asia/Colombo",
    ...overrides,
  };
}
