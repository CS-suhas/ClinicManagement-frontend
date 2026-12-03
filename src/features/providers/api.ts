import {
  keepPreviousData,
  type QueryKey,
  useQuery,
} from "@tanstack/react-query";
import { useState } from "react";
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
import type { Mutation, Query } from "@/lib/api";
import {
  type AppointmentListResponse,
  type ClinicResponse,
  newId,
  orNull,
  type PagedResponseOfProviderResponse,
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
import type { Decision, ProviderPanel } from "./types";

export const ALL_CLINICS = "all";

export function useProviderList(
  clinicFilter: string,
): PagedList<PagedResponseOfProviderResponse> {
  const clinicId = clinicFilter === ALL_CLINICS ? undefined : clinicFilter;
  return usePagedList((page) =>
    getSearchProvidersQueryOptions({ ...pageQuery(page), clinicId }),
  );
}

function isStatusKey(key: QueryKey, status: VerificationStatus): boolean {
  const params = key[1];
  return (
    typeof params === "object" &&
    params !== null &&
    "verificationStatus" in params &&
    params.verificationStatus === status
  );
}

export function useProvidersByStatus(
  status: VerificationStatus,
  search: string,
): Query<Provider[]> {
  const query = useSearchProviders(
    {
      verificationStatus: status,
      Search: search || undefined,
      Page: 1,
      PageSize: 100,
    },
    {
      query: {
        select: (page) => page.items,
        placeholderData: (previous, previousQuery) =>
          previousQuery && isStatusKey(previousQuery.queryKey, status)
            ? keepPreviousData(previous)
            : undefined,
      },
    },
  );
  return query;
}

export function useClinicProviders(clinicId: string | null): Query<Provider[]> {
  const query = useGetClinicProviders(clinicId ?? "", {
    query: { enabled: clinicId !== null },
  });
  return query;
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

export function useDeleteProvider(): Mutation<void, { id: string }> {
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
  const now = Date.now();
  const [todaySlots, nextAvailableStart] = await Promise.all([
    fetchProviderBusyCount(providerId, localDayOf(now)),
    resolveNextFreeSlot(providerId, data.nextAvailableStart ?? null, now),
  ]);
  return { clinic: data.clinic ?? null, todaySlots, nextAvailableStart };
}

export function useProviderPanel(providerId: string): Query<ProviderPanel> {
  return useQuery({
    queryKey: resourceKey("providers", providerId, "panel"),
    queryFn: () => fetchProviderPanel(providerId),
  });
}

export function useProviderUpcoming(
  providerId: string,
  allowed: boolean,
): Query<AppointmentListResponse[]> {
  const [today] = useState(() => localDayOf(Date.now()));
  const query = useSearchAppointments(
    {
      ProviderId: providerId,
      From: toOffsetDateTime(`${today}T00:00`),
      Page: 1,
      PageSize: 5,
    },
    { query: { enabled: allowed, select: (page) => page.items } },
  );
  return query;
}
