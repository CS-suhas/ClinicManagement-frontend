import { useQuery } from "@tanstack/react-query";
import type { VerificationStatus } from "@/features/auth/schemas";
import {
  fetchProviderBusyCount,
  fetchProviderSummary,
  resolveNextFreeSlot,
} from "@/features/doctors/api";
import { localDayOf } from "@/features/doctors/utils";
import { pageQuery, usePagedList } from "@/hooks/use-paged-list";
import { newId, orNull } from "@/lib/api";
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
import { toOffsetDateTime } from "@/lib/dates";
import { PROVIDER_CHANGES, resourceKey } from "@/lib/query-client";
import type { ProviderForm } from "./schemas";

export const ALL_CLINICS = "all";

export type Decision = "verify" | "reject";

export function useProviderList(clinicFilter: string) {
  const clinicId = clinicFilter === ALL_CLINICS ? undefined : clinicFilter;
  return usePagedList((page) =>
    getSearchProvidersQueryOptions({ ...pageQuery(page), clinicId }),
  );
}

export const useProvidersByStatus = (
  status: VerificationStatus,
  search: string,
) =>
  useSearchProviders(
    {
      verificationStatus: status,
      Search: search || undefined,
      Page: 1,
      PageSize: 100,
    },
    { query: { select: (page) => page.items } },
  );

export const useClinicProviders = (clinicId: string | null) =>
  useGetClinicProviders(clinicId ?? "", {
    query: { enabled: clinicId !== null },
  });

export const fetchClinic = (id: string) => getClinic(id);

export const decideProvider = (id: string, decision: Decision) =>
  decision === "verify" ? verifyProvider(id) : rejectProvider(id);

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
  return (id: string | undefined, values: ProviderForm) =>
    id
      ? update.mutateAsync({ id, data: { id, ...values } })
      : create.mutateAsync({ data: { id: newId(), ...values } });
}

export const useDeleteProvider = () =>
  useDeleteProviderMutation({
    mutation: {
      meta: {
        invalidates: PROVIDER_CHANGES,
        success: "Provider deleted",
        error: "Could not delete provider",
      },
    },
  });

async function fetchProviderPanel(providerId: string) {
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

export function useProviderPanel(providerId: string) {
  return useQuery({
    queryKey: resourceKey("providers", providerId, "panel"),
    queryFn: () => fetchProviderPanel(providerId),
  });
}

export const useProviderUpcoming = (providerId: string, allowed: boolean) =>
  useSearchAppointments(
    {
      ProviderId: providerId,
      From: toOffsetDateTime(`${localDayOf(Date.now())}T00:00`),
      Page: 1,
      PageSize: 5,
    },
    { query: { enabled: allowed, select: (page) => page.items } },
  );
