import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useCallback } from "react";
import type {
  CreatedResponse,
  PagedResponseOfAppointmentListResponse,
  PagedResponseOfPatientListItemResponse,
  PagedResponseOfProviderResponse,
  PatientResponse,
  ProviderResponse,
  Query,
} from "@/lib/api";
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
  getGetProviderQueryOptions,
  getSearchProvidersQueryKey,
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
import type { AppointmentScope, DateWindow } from "./types";
import { scopeFilter } from "./utils";

const PAGE_SIZE = 100;
const MAX_PAGES = 20;
const PENDING_PAGE_SIZE = 50;
const OPTIONS_PAGE = { Page: 1, PageSize: 100 };

function byStart(a: AppointmentListItem, b: AppointmentListItem): number {
  return Date.parse(a.appointmentDateTime) - Date.parse(b.appointmentDateTime);
}

async function fetchRange(
  scope: AppointmentScope,
  range: DateWindow,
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
  range: DateWindow | null,
  scope: AppointmentScope,
): Query<AppointmentListItem[]> {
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
): Query<PagedResponseOfAppointmentListResponse> {
  const query = useSearchAppointments(
    {
      ProviderId: providerId ?? undefined,
      Status: "REQUESTED",
      From: todayKey ? localMidnightIso(todayKey) : undefined,
      Page: 1,
      PageSize: PENDING_PAGE_SIZE,
    },
    { query: { enabled: !!providerId && !!todayKey } },
  );
  return query;
}

export function useAppointmentSettings(): Query<AppointmentSettings> {
  const query = useGetAppointmentSettings({
    query: {
      select: (raw) => {
        const parsed = appointmentSettingsSchema.safeParse(raw);
        if (!parsed.success)
          throw new Error("The API returned invalid appointment settings.");
        return parsed.data;
      },
    },
  });
  return query;
}

export function useProviders(enabled: boolean): Query<ProviderResponse[]> {
  const query = useGetProviders({ query: { enabled } });
  return query;
}

export function usePatientOptions(
  search: string,
): Query<PagedResponseOfPatientListItemResponse> {
  const query = useSearchPatients({
    Search: search || undefined,
    ...OPTIONS_PAGE,
  });
  return query;
}

export function useProviderOptions(
  clinicId: string,
  search: string,
): Query<PagedResponseOfProviderResponse> {
  const query = useSearchProviders(
    { clinicId, Search: search || undefined, ...OPTIONS_PAGE },
    { query: { enabled: clinicId !== "" } },
  );
  return query;
}

export function useClinicOfProvider(): (
  providerId: string,
) => Promise<string | null> {
  const queryClient = useQueryClient();
  return useCallback(
    async (providerId: string): Promise<string | null> => {
      const pages = queryClient.getQueriesData<PagedResponseOfProviderResponse>(
        { queryKey: getSearchProvidersQueryKey() },
      );
      for (const [, page] of pages) {
        const match = page?.items.find((p) => p.id === providerId);
        if (match) return match.clinicId;
      }
      try {
        const provider = await queryClient.ensureQueryData(
          getGetProviderQueryOptions(providerId),
        );
        return provider.clinicId;
      } catch {
        return null;
      }
    },
    [queryClient],
  );
}

export function usePatientById(id: string | undefined): Query<PatientResponse> {
  const query = useGetPatient(id ?? "", {
    query: { enabled: id !== undefined },
  });
  return query;
}

export function createAppointment(
  id: string,
  input: AppointmentInput,
): Promise<CreatedResponse> {
  return bookAppointment({ id, ...input });
}

export function updateAppointment(
  id: string,
  input: AppointmentInput,
): Promise<void> {
  return updateAppointmentRequest(id, { id, ...input });
}

export function deleteAppointment(id: string): Promise<void> {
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
