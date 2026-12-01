import {
  type UseMutationResult,
  type UseQueryResult,
  useQuery,
} from "@tanstack/react-query";
import type { VerificationStatus } from "@/features/auth/schemas";
import {
  fetchProviderBusyCount,
  fetchProviderSummary,
  resolveNextFreeSlot,
} from "@/features/doctors/api";
import { localDayOf } from "@/features/doctors/utils";
import {
  type PagedList,
  pageQuery,
  usePagedList,
} from "@/hooks/use-paged-list";
import {
  type ApiError,
  type AppointmentListResponse,
  type ClinicResponse,
  newId,
  orNull,
  type PagedResponseOfProviderResponse,
  type ProviderSummaryResponse,
} from "@/lib/api";
import { useSearchAppointments } from "@/lib/api/gen/appointments/appointments";
import {
  getClinic,
  useGetClinicProviders,
} from "@/lib/api/gen/clinics/clinics";
import {
  getSearchProvidersQueryOptions,
  rejectProvider,
  useCreateProvider,
  useDeleteProvider as useDeleteProviderMutation,
  useSearchProviders,
  useUpdateProvider,
  verifyProvider,
} from "@/lib/api/gen/providers/providers";
import { toOffsetDateTime } from "@/lib/datetime";
import { PROVIDER_CHANGES, resourceKey } from "@/lib/query-client";
import type { Provider, ProviderForm } from "./schemas";

export const ALL_CLINICS = "all";

export type Decision = "verify" | "reject";

export type ProviderPanel = {
  clinic: NonNullable<ProviderSummaryResponse["clinic"]> | null;
  nextAvailableStart: string | null;
  todaySlots: Awaited<ReturnType<typeof fetchProviderBusyCount>> | null;
};

export function useProviderList(
  clinicFilter: string,
): PagedList<PagedResponseOfProviderResponse> {
  const clinicId = clinicFilter === ALL_CLINICS ? undefined : clinicFilter;
  return usePagedList((page) =>
    getSearchProvidersQueryOptions({ ...pageQuery(page), clinicId }),
  );
}

export function useProvidersByStatus(
  status: VerificationStatus,
  search: string,
): UseQueryResult<Provider[], ApiError | null> {
  return useSearchProviders(
    {
      verificationStatus: status,
      Search: search || undefined,
      Page: 1,
      PageSize: 100,
    },
    { query: { select: (page) => page.items } },
  );
}

export function useClinicProviders(
  clinicId: string | null,
): UseQueryResult<Provider[] | undefined, ApiError | null> {
  return useGetClinicProviders(clinicId ?? "", {
    query: { enabled: clinicId !== null },
  });
}

export function fetchClinic(id: string): Promise<ClinicResponse> {
  return getClinic(id);
}

export function decideProvider(id: string, decision: Decision): Promise<void> {
  return decision === "verify" ? verifyProvider(id) : rejectProvider(id);
}

export function useSaveProvider() {
  const create = useCreateProvider({
    mutation: {
      meta: { invalidates: PROVIDER_CHANGES, success: "Provider added" },
    },
  });
  const update = useUpdateProvider({
    mutation: {
      meta: { invalidates: PROVIDER_CHANGES, success: "Provider saved" },
    },
  });
  return (id: string | undefined, values: ProviderForm): Promise<unknown> =>
    id
      ? update.mutateAsync({ id, data: { id, ...values } })
      : create.mutateAsync({ data: { id: newId(), ...values } });
}

export function useDeleteProvider(): UseMutationResult<
  void,
  ApiError,
  { id: string }
> {
  return useDeleteProviderMutation({
    mutation: {
      meta: {
        invalidates: PROVIDER_CHANGES,
        success: "Provider deleted",
        error: "Could not delete provider",
      },
    },
  });
}

async function fetchProviderPanel(providerId: string): Promise<ProviderPanel> {
  const data = await orNull(() => fetchProviderSummary(providerId));
  if (!data)
    return { clinic: null, nextAvailableStart: null, todaySlots: null };
  return {
    clinic: data.clinic ?? null,
    todaySlots: await fetchProviderBusyCount(
      providerId,
      localDayOf(Date.now()),
    ),
    nextAvailableStart: await resolveNextFreeSlot(
      providerId,
      data.nextAvailableStart ?? null,
      Date.now(),
    ),
  };
}

export function useProviderPanel(
  providerId: string,
): UseQueryResult<ProviderPanel, Error> {
  return useQuery({
    queryKey: resourceKey("providers", providerId, "panel"),
    queryFn: () => fetchProviderPanel(providerId),
  });
}

export function useProviderUpcoming(
  providerId: string,
  allowed: boolean,
): UseQueryResult<AppointmentListResponse[], ApiError | null> {
  return useSearchAppointments(
    {
      ProviderId: providerId,
      From: toOffsetDateTime(`${localDayOf(Date.now())}T00:00`),
      Page: 1,
      PageSize: 5,
    },
    { query: { enabled: allowed, select: (page) => page.items } },
  );
}
