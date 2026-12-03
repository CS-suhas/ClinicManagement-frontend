import type { Locator, Page as PlaywrightPage } from "@playwright/test";
import type {
  AllergyTypeResponse,
  AppointmentListResponse,
  PatientAllergyResponse,
  PatientListItemResponse,
  PatientSummaryResponse,
  PatientVisitResponse,
  ProviderPatientRosterItem,
} from "@/lib/api";

export type Paged<T> = {
  items: T[];
  totalCount: number;
  page: number;
  pageSize: number;
};

export function paged<T>(
  items: T[],
  overrides: Partial<Paged<T>> = {},
): Paged<T> {
  return {
    items,
    totalCount: items.length,
    page: 1,
    pageSize: 20,
    ...overrides,
  };
}

export function buildPatientListItem(
  overrides: Partial<PatientListItemResponse> = {},
): PatientListItemResponse {
  return {
    id: "patient-1",
    firstName: "Ada",
    lastName: "Silva",
    dateOfBirth: "1990-04-12",
    phoneNumber: "+94 77 123 4567",
    email: "ada@example.com",
    allergyCount: 0,
    highestSeverity: null,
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
    appointmentDateTime: "2026-12-01T04:30:00Z",
    reasonForVisit: null,
    status: "COMPLETED",
    patientAllergyCount: 0,
    patientHighestAllergySeverity: null,
    createdAtUtc: "2026-11-01T00:00:00Z",
    statusChangedAtUtc: "2026-11-01T00:00:00Z",
    ...overrides,
  };
}

export function buildVisit(
  overrides: Partial<PatientVisitResponse> = {},
): PatientVisitResponse {
  return {
    id: "visit-1",
    appointmentDateTime: "2026-12-01T04:30:00Z",
    reasonForVisit: null,
    status: "COMPLETED",
    providerName: "Nimal Perera",
    ...overrides,
  };
}

export function buildSummary(
  overrides: Partial<PatientSummaryResponse> = {},
): PatientSummaryResponse {
  return {
    patient: {
      id: "patient-1",
      firstName: "Ada",
      lastName: "Silva",
      dateOfBirth: "1990-04-12",
      email: "ada@example.com",
      phoneNumber: "+94 77 123 4567",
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
    ...overrides,
  };
}

export function buildAllergyType(
  overrides: Partial<AllergyTypeResponse> = {},
): AllergyTypeResponse {
  return {
    id: "allergy-1",
    name: "Peanuts",
    patientCount: 0,
    ...overrides,
  };
}

export function buildPatientAllergy(
  overrides: Partial<PatientAllergyResponse> = {},
): PatientAllergyResponse {
  return {
    id: "patient-allergy-1",
    allergyId: "allergy-1",
    name: "Peanuts",
    severity: "SEVERE",
    notes: null,
    ...overrides,
  };
}

export function buildRosterItem(
  overrides: Partial<ProviderPatientRosterItem> = {},
): ProviderPatientRosterItem {
  return {
    patient: buildPatientListItem(),
    lastVisit: null,
    nextVisit: null,
    appointmentCount: 1,
    ...overrides,
  };
}

export function notifications(page: PlaywrightPage): Locator {
  return page.getByRole("region", { name: "Notifications" });
}
