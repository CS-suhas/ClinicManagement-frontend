import {
  keepPreviousData,
  type UseQueryResult,
  useQuery,
} from "@tanstack/react-query";
import type { ErrorType } from "@/lib/api/fetcher";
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
  type getPatient,
  type searchPatients,
  useGetPatient,
  useSearchPatients,
} from "@/lib/api/gen/patients/patients";
import {
  type getProviders,
  type searchProviders,
  useGetProviders,
  useSearchProviders,
} from "@/lib/api/gen/providers/providers";
import { useGetAppointmentSettings } from "@/lib/api/gen/reference-data/reference-data";
import { localMidnightIso } from "@/lib/datetime";
import { resourceKey } from "@/lib/query-client";
import {
  type AppointmentAction,
  type AppointmentInput,
  type AppointmentListItem,
  type AppointmentSettings,
  appointmentSettingsSchema,
} from "./schemas";
import { type AppointmentScope, scopeFilter } from "./utils";

const PAGE_SIZE = 100;
const MAX_PAGES = 20;
const PENDING_PAGE_SIZE = 50;
const OPTIONS_PAGE = { Page: 1, PageSize: 100 };

export type DateRange = { from: string; to: string };

function byStart(a: AppointmentListItem, b: AppointmentListItem): number {
  return Date.parse(a.appointmentDateTime) - Date.parse(b.appointmentDateTime);
}

async function fetchRange(
  scope: AppointmentScope,
  range: DateRange,
): Promise<AppointmentListItem[]> {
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
): UseQueryResult<AppointmentListItem[], Error> {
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

export function usePendingRequestsQuery(
  providerId: string | null,
  todayKey: string | null,
): UseQueryResult<
  Awaited<ReturnType<typeof searchAppointments>> | undefined,
  ErrorType<unknown> | null
> {
  return useSearchAppointments(
    {
      ProviderId: providerId ?? undefined,
      Status: "REQUESTED",
      From: todayKey ? localMidnightIso(todayKey) : undefined,
      Page: 1,
      PageSize: PENDING_PAGE_SIZE,
    },
    { query: { enabled: !!providerId && !!todayKey } },
  );
}

export function useAppointmentSettings(): UseQueryResult<
  AppointmentSettings | undefined,
  ErrorType<unknown> | null
> {
  return useGetAppointmentSettings({
    query: {
      select: (raw) => {
        const parsed = appointmentSettingsSchema.safeParse(raw);
        if (!parsed.success)
          throw new Error("The API returned invalid appointment settings.");
        return parsed.data;
      },
    },
  });
}

export function useProviders(
  enabled: boolean,
): UseQueryResult<
  Awaited<ReturnType<typeof getProviders>> | undefined,
  ErrorType<unknown> | null
> {
  return useGetProviders({ query: { enabled } });
}

export function usePatientOptions(
  search: string,
): UseQueryResult<
  Awaited<ReturnType<typeof searchPatients>> | undefined,
  ErrorType<unknown> | null
> {
  return useSearchPatients({ Search: search || undefined, ...OPTIONS_PAGE });
}

export function useProviderOptions(
  clinicId: string,
  search: string,
): UseQueryResult<
  Awaited<ReturnType<typeof searchProviders>> | undefined,
  ErrorType<unknown> | null
> {
  return useSearchProviders(
    { clinicId, Search: search || undefined, ...OPTIONS_PAGE },
    { query: { enabled: clinicId !== "" } },
  );
}

export function usePatientById(
  id: string | undefined,
): UseQueryResult<
  Awaited<ReturnType<typeof getPatient>> | undefined,
  ErrorType<unknown> | null
> {
  return useGetPatient(id ?? "", { query: { enabled: id !== undefined } });
}

export function createAppointment(
  id: string,
  input: AppointmentInput,
): ReturnType<typeof bookAppointment> {
  return bookAppointment({ id, ...input });
}

export function updateAppointment(
  id: string,
  input: AppointmentInput,
): ReturnType<typeof updateAppointmentRequest> {
  return updateAppointmentRequest(id, { id, ...input });
}

export function deleteAppointment(
  id: string,
): ReturnType<typeof deleteAppointmentRequest> {
  return deleteAppointmentRequest(id);
}

const transitions = {
  confirm: confirmAppointment,
  decline: declineAppointment,
  complete: completeAppointment,
  cancel: cancelAppointment,
} satisfies Record<AppointmentAction, (id: string) => Promise<unknown>>;

export function transitionAppointment(
  id: string,
  action: AppointmentAction,
): Promise<unknown> {
  return transitions[action](id);
}
