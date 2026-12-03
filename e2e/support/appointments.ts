import type {
  AppointmentListResponse,
  ClinicSummaryResponse,
  PagedResponseOfAppointmentListResponse,
  PagedResponseOfClinicListItemResponse,
  PagedResponseOfPatientListItemResponse,
  PagedResponseOfProviderResponse,
  PatientListItemResponse,
} from "@/lib/api";
import { buildClinic, buildProvider } from "../fixtures";
import type { MockApi, Reply } from "../mock-api";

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
    appointmentDateTime: "2026-12-10T10:00:00+05:30",
    reasonForVisit: "Persistent cough",
    status: "CONFIRMED",
    patientAllergyCount: 0,
    patientHighestAllergySeverity: null,
    createdAtUtc: "2026-12-01T04:00:00Z",
    statusChangedAtUtc: "2026-12-01T04:00:00Z",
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

export function buildClinicSummary(
  overrides: Partial<ClinicSummaryResponse> = {},
): ClinicSummaryResponse {
  return {
    clinic: {
      id: "clinic-1",
      name: "Central Clinic",
      address: "12 Main Street, Colombo",
      phoneNumber: "+94 11 234 5678",
    },
    providerCount: 3,
    todayAppointmentCount: 4,
    topSpecialties: ["General Practice"],
    providers: [buildProvider()],
    ...overrides,
  };
}

export function paged<T>(items: T[]): {
  items: T[];
  totalCount: number;
  page: number;
  pageSize: number;
} {
  return { items, totalCount: items.length, page: 1, pageSize: 100 };
}

export type AppointmentStore = {
  items: AppointmentListResponse[];
};

export function mockAppointmentSearch(
  api: MockApi,
  store: AppointmentStore,
): void {
  api.respond("GET", "/api/appointments/search", (_request, url): Reply => {
    const status = url.searchParams.get("Status");
    const from = url.searchParams.get("From");
    const to = url.searchParams.get("To");
    const items = store.items.filter(
      (item) =>
        (!status || item.status === status) &&
        (!from || Date.parse(item.appointmentDateTime) >= Date.parse(from)) &&
        (!to || Date.parse(item.appointmentDateTime) < Date.parse(to)),
    );
    return {
      body: paged(items) satisfies PagedResponseOfAppointmentListResponse,
    };
  });
}

export function mockFormLookups(api: MockApi): void {
  const clinic = buildClinic();
  const provider = buildProvider();
  api
    .on(
      "GET",
      "/api/patients/search",
      paged([
        buildPatientListItem(),
        buildPatientListItem({
          id: "patient-2",
          firstName: "Kamal",
          lastName: "Fernando",
        }),
      ]) satisfies PagedResponseOfPatientListItemResponse,
    )
    .on(
      "GET",
      "/api/clinics/search",
      paged([clinic]) satisfies PagedResponseOfClinicListItemResponse,
    )
    .respond("GET", "/api/providers/search", (_request, url): Reply => {
      const clinicId = url.searchParams.get("clinicId");
      return {
        body: paged(
          clinicId === provider.clinicId ? [provider] : [],
        ) satisfies PagedResponseOfProviderResponse,
      };
    });
}
