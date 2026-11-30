import { useMutation, useQuery } from "@tanstack/react-query";
import { useAuth } from "@/features/auth/auth-provider";
import { hasRole } from "@/features/auth/permissions";
import { pageQuery, usePagedList } from "@/hooks/use-paged-list";
import {
  type ClinicResponse,
  newId,
  orNull,
  type ProviderResponse,
} from "@/lib/api";
import {
  deleteClinic as deleteClinicById,
  getClinicSummary,
  getSearchClinicsQueryOptions,
  useCreateClinic,
  useGetClinics,
  useSearchClinics,
  useUpdateClinic,
} from "@/lib/api/gen/clinics/clinics";
import {
  searchProviderDirectory,
  searchProviders,
} from "@/lib/api/gen/providers/providers";
import { resourceKey } from "@/lib/query-client";
import type { ClinicForm } from "./schemas";

const TOP_DOCTORS = 5;
const PREVIEW_DOCTORS = 8;
const DIRECTORY_PAGE_SIZE = 100;
const MAX_DIRECTORY_PAGES = 5;

export type ClinicDoctorRef = Pick<
  ProviderResponse,
  "id" | "firstName" | "lastName" | "specialty"
>;

export type ClinicDoctorPreview = {
  count: number;
  doctors: ClinicDoctorRef[];
};

export type ClinicSummary = {
  clinic: ClinicResponse | null;
  providerCount: number;
  providers: ClinicDoctorRef[];
  topSpecialties: string[];
  todayAppointmentCount: number | null;
};

const EMPTY_SUMMARY: ClinicSummary = {
  clinic: null,
  providerCount: 0,
  providers: [],
  topSpecialties: [],
  todayAppointmentCount: null,
};

const toDoctorRef = ({
  id,
  firstName,
  lastName,
  specialty,
}: ClinicDoctorRef): ClinicDoctorRef => ({
  id,
  firstName,
  lastName,
  specialty,
});

export function useClinicList() {
  return usePagedList((page) => getSearchClinicsQueryOptions(pageQuery(page)));
}

export function useSaveClinic() {
  const invalidates = ["clinics", "providers", "dashboard"] as const;
  const create = useCreateClinic({
    mutation: { meta: { invalidates, success: "Clinic added" } },
  });
  const update = useUpdateClinic({
    mutation: { meta: { invalidates, success: "Clinic saved" } },
  });
  return (id: string | undefined, values: ClinicForm) =>
    id
      ? update.mutateAsync({ id, data: { id, ...values } })
      : create.mutateAsync({ data: { id: newId(), ...values } });
}

async function deleteClinic(id: string) {
  const { totalCount } = await searchProviders({
    clinicId: id,
    Page: 1,
    PageSize: 1,
  });
  if (totalCount > 0)
    throw new Error(
      `Cannot delete: ${totalCount} provider(s) still belong to this clinic.`,
    );
  await deleteClinicById(id);
}

export function useDeleteClinic() {
  return useMutation({
    meta: {
      invalidates: ["clinics", "dashboard"],
      success: "Clinic deleted",
      error: "Could not delete clinic",
    },
    mutationFn: deleteClinic,
  });
}

async function fetchDoctorPreviews(): Promise<
  Record<string, ClinicDoctorPreview>
> {
  const doctors: ProviderResponse[] = [];
  for (let page = 1; page <= MAX_DIRECTORY_PAGES; page++) {
    const result = await searchProviderDirectory({
      Page: page,
      PageSize: DIRECTORY_PAGE_SIZE,
    });
    doctors.push(...result.items);
    if (doctors.length >= result.totalCount || result.items.length === 0) break;
  }
  const byClinic: Record<string, ClinicDoctorPreview> = {};
  for (const doctor of doctors) {
    const preview = byClinic[doctor.clinicId] ?? { count: 0, doctors: [] };
    preview.count++;
    if (preview.doctors.length < PREVIEW_DOCTORS)
      preview.doctors.push(toDoctorRef(doctor));
    byClinic[doctor.clinicId] = preview;
  }
  return byClinic;
}

export function useClinicDoctorPreview() {
  return useQuery({
    queryKey: resourceKey("clinics", "doctor-preview"),
    queryFn: fetchDoctorPreviews,
  });
}

async function fetchClinicSummary(
  clinicId: string,
  staff: boolean,
): Promise<ClinicSummary> {
  const data = await orNull(() => getClinicSummary(clinicId));
  if (!data) return EMPTY_SUMMARY;
  return {
    ...data,
    providers: data.providers.slice(0, TOP_DOCTORS).map(toDoctorRef),
    todayAppointmentCount: staff ? data.todayAppointmentCount : null,
  };
}

export function useClinicSummary(clinicId: string | null, enabled = true) {
  const { user } = useAuth();
  const staff =
    hasRole(user, "admin") ||
    (clinicId !== null && !!user?.clinicAdminOf.includes(clinicId));
  return useQuery({
    queryKey: resourceKey("clinics", clinicId, "summary", user?.subject, staff),
    queryFn: () =>
      user && clinicId !== null
        ? fetchClinicSummary(clinicId, staff)
        : EMPTY_SUMMARY,
    enabled: enabled && clinicId !== null,
  });
}

export const useClinicOptions = (search: string) =>
  useSearchClinics({ Search: search || undefined, Page: 1, PageSize: 100 });

export const useAllClinics = (enabled = true) =>
  useGetClinics({ query: { enabled } });
