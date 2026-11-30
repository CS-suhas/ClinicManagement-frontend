import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  bookAppointment,
  cancelAppointment,
  completeAppointment,
  confirmAppointment,
  declineAppointment,
  deleteAppointment as deleteAppointmentRequest,
  searchAppointments,
  updateAppointment as updateAppointmentRequest,
  useSearchAppointments,
} from "@/lib/api/gen/appointments/appointments";
import {
  useGetPatient,
  useSearchPatients,
} from "@/lib/api/gen/patients/patients";
import {
  useGetProviders,
  useSearchProviders,
} from "@/lib/api/gen/providers/providers";
import { useGetAppointmentSettings } from "@/lib/api/gen/reference-data/reference-data";
import { localMidnightIso } from "@/lib/dates";
import { resourceKey } from "@/lib/query-client";
import {
  type AppointmentAction,
  type AppointmentInput,
  type AppointmentListItem,
  appointmentSettingsSchema,
} from "./schemas";
import { type AppointmentScope, scopeFilter } from "./utils";

const PAGE_SIZE = 100;
const MAX_PAGES = 20;
const PENDING_PAGE_SIZE = 50;
const OPTIONS_PAGE = { Page: 1, PageSize: 100 };

export type DateRange = { from: string; to: string };

const byStart = (a: AppointmentListItem, b: AppointmentListItem) =>
  Date.parse(a.appointmentDateTime) - Date.parse(b.appointmentDateTime);

async function fetchRange(scope: AppointmentScope, range: DateRange) {
  const filter = scopeFilter(scope);
  if (!filter) return [];
  const found: AppointmentListItem[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const result = await searchAppointments({
      From: range.from,
      To: range.to,
      ClinicId: filter.clinicId,
      ProviderId: filter.providerId,
      PatientId: filter.patientId,
      Page: page,
      PageSize: PAGE_SIZE,
    });
    found.push(...result.items);
    if (result.items.length < PAGE_SIZE || found.length >= result.totalCount)
      break;
  }
  return found.sort(byStart);
}

export function useAppointmentRange(
  range: DateRange | null,
  scope: AppointmentScope,
) {
  return useQuery({
    queryKey: resourceKey(
      "appointments",
      "range",
      range?.from,
      range?.to,
      scope,
    ),
    queryFn: () => (range ? fetchRange(scope, range) : []),
    enabled: range !== null,
    placeholderData: keepPreviousData,
  });
}

export const usePendingRequestsQuery = (
  providerId: string | null,
  todayKey: string | null,
) =>
  useSearchAppointments(
    {
      ProviderId: providerId ?? undefined,
      Status: "REQUESTED",
      From: todayKey ? localMidnightIso(todayKey) : undefined,
      Page: 1,
      PageSize: PENDING_PAGE_SIZE,
    },
    { query: { enabled: !!providerId && !!todayKey } },
  );

export const useAppointmentSettings = () =>
  useGetAppointmentSettings({
    query: {
      select: (raw) => {
        const parsed = appointmentSettingsSchema.safeParse(raw);
        if (!parsed.success)
          throw new Error("The API returned invalid appointment settings.");
        return parsed.data;
      },
    },
  });

export const useProviders = (enabled: boolean) =>
  useGetProviders({ query: { enabled } });

export const usePatientOptions = (search: string) =>
  useSearchPatients({ Search: search || undefined, ...OPTIONS_PAGE });

export const useProviderOptions = (clinicId: string, search: string) =>
  useSearchProviders(
    { clinicId, Search: search || undefined, ...OPTIONS_PAGE },
    { query: { enabled: clinicId !== "" } },
  );

export const usePatientById = (id: string | undefined) =>
  useGetPatient(id ?? "", { query: { enabled: id !== undefined } });

export const createAppointment = (id: string, input: AppointmentInput) =>
  bookAppointment({ id, ...input });

export const updateAppointment = (id: string, input: AppointmentInput) =>
  updateAppointmentRequest(id, { id, ...input });

export const deleteAppointment = (id: string) => deleteAppointmentRequest(id);

const transitions = {
  confirm: confirmAppointment,
  decline: declineAppointment,
  complete: completeAppointment,
  cancel: cancelAppointment,
} satisfies Record<AppointmentAction, (id: string) => Promise<unknown>>;

export const transitionAppointment = (id: string, action: AppointmentAction) =>
  transitions[action](id);
