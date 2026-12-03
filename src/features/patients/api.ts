import { useMutation, useQuery } from "@tanstack/react-query";
import { useCallback } from "react";
import { useAuth } from "@/features/auth/auth-provider";
import { useNow } from "@/hooks/use-now";
import {
  type PagedList,
  pageQuery,
  usePagedList,
} from "@/hooks/use-paged-list";
import type {
  AllergySeverity,
  Mutation,
  PagedResponseOfAllergyTypeResponse,
  PagedResponseOfPatientListItemResponse,
  PagedResponseOfProviderPatientRosterItem,
  PatientAllergyResponse,
  Query,
} from "@/lib/api";
import { newId, orNull } from "@/lib/api";
import { searchAppointments } from "@/lib/api/gen/appointments/appointments";
import {
  deletePatientAllergy,
  deletePatient as deletePatientRecord,
  getPatientAllergies,
  getPatientSummary,
  getSearchPatientsQueryOptions,
  useAddPatientAllergy as useAddPatientAllergyMutation,
  useCreatePatient,
  useDeletePatientAllergy,
  useGetPatientAllergyOptions,
  useSearchPatientAllergies,
  useUpdatePatient,
  useUpdatePatientAllergy as useUpdatePatientAllergyMutation,
} from "@/lib/api/gen/patients/patients";
import { getGetProviderPatientRosterQueryOptions } from "@/lib/api/gen/providers/providers";
import { useGetAllergySeverities } from "@/lib/api/gen/reference-data/reference-data";
import { resourceKey } from "@/lib/query-client";
import type {
  AppointmentListItem,
  PatientForm,
  PatientSummary,
} from "./schemas";
import type { PatientVisits } from "./types";
import { groupVisitsByPatient } from "./utils";

const APPOINTMENT_PAGE_SIZE = 200;
const ALLERGY_PAGE = { Page: 1, PageSize: 100 };

export function usePatientList(): PagedList<PagedResponseOfPatientListItemResponse> {
  return usePagedList((page) => getSearchPatientsQueryOptions(pageQuery(page)));
}

export function useProviderRoster(
  providerId: string | null,
): PagedList<PagedResponseOfProviderPatientRosterItem> {
  return usePagedList((page) =>
    getGetProviderPatientRosterQueryOptions(providerId ?? "", pageQuery(page), {
      query: { enabled: providerId !== null },
    }),
  );
}

async function fetchAllAppointments(): Promise<AppointmentListItem[]> {
  const items: AppointmentListItem[] = [];
  for (let page = 1; ; page++) {
    const result = await searchAppointments({
      Page: page,
      PageSize: APPOINTMENT_PAGE_SIZE,
    });
    items.push(...result.items);
    if (result.items.length === 0 || items.length >= result.totalCount)
      return items;
  }
}

export function usePatientVisits(
  patientIds: string[],
): Query<Map<string, PatientVisits>> {
  const now = useNow();
  const select = useCallback(
    (appointments: AppointmentListItem[]): Map<string, PatientVisits> =>
      groupVisitsByPatient(appointments, patientIds, now ?? 0),
    [patientIds, now],
  );
  return useQuery({
    queryKey: resourceKey("appointments", "all"),
    queryFn: fetchAllAppointments,
    enabled: patientIds.length > 0 && now !== null,
    select,
  });
}

const PATIENT_CHANGES = ["patients", "dashboard"] as const;

export function useSavePatient() {
  const create = useCreatePatient({
    mutation: {
      meta: {
        invalidates: PATIENT_CHANGES,
        success: "Patient added",
        error: "Could not add patient",
      },
    },
  });
  const update = useUpdatePatient({
    mutation: {
      meta: {
        invalidates: PATIENT_CHANGES,
        success: "Patient saved",
        error: "Could not update patient",
      },
    },
  });
  return (id: string | undefined, values: PatientForm): Promise<unknown> =>
    id
      ? update.mutateAsync({ id, data: { id, ...values } })
      : create.mutateAsync({ data: { id: newId(), ...values } });
}

async function deletePatient(id: string): Promise<void> {
  const { totalCount } = await searchAppointments({
    PatientId: id,
    Page: 1,
    PageSize: 1,
  });
  if (totalCount > 0)
    throw new Error(`Cannot delete: patient has ${totalCount} appointment(s).`);
  const allergies = await getPatientAllergies(id);
  await Promise.all(
    allergies.map(({ allergyId }) => deletePatientAllergy(id, allergyId)),
  );
  await deletePatientRecord(id);
}

export function useDeletePatient(): Mutation<void, string> {
  return useMutation({
    meta: {
      invalidates: PATIENT_CHANGES,
      success: "Patient deleted",
      error: "Could not delete patient",
    },
    mutationFn: deletePatient,
  });
}

export const hiddenPatientSummary: PatientSummary = {
  patient: null,
  allergies: null,
  lastVisit: null,
  nextVisit: null,
  counts: null,
  recent: null,
};

export async function loadPatientSummary(
  patientId: string,
): Promise<PatientSummary> {
  const data = await orNull(() => getPatientSummary(patientId));
  return { ...hiddenPatientSummary, ...data };
}

export function usePatientSummary(
  patientId: string,
  enabled = true,
): Query<PatientSummary> {
  const { user } = useAuth();
  return useQuery({
    queryKey: resourceKey("patients", patientId, "summary", user?.subject),
    queryFn: () =>
      user ? loadPatientSummary(patientId) : hiddenPatientSummary,
    enabled,
  });
}

export function useAllergySeverities(): Query<AllergySeverity[]> {
  const query = useGetAllergySeverities({
    query: { staleTime: Number.POSITIVE_INFINITY },
  });
  return query;
}

export function usePatientAllergyList(
  patientId: string,
  enabled: boolean,
): Query<PatientAllergyResponse[]> {
  const query = useSearchPatientAllergies(patientId, ALLERGY_PAGE, {
    query: { enabled: enabled && !!patientId, select: (page) => page.items },
  });
  return query;
}

export function usePatientAllergyOptions(
  patientId: string,
  selectedAllergyId: string | undefined,
  enabled: boolean,
): Query<PagedResponseOfAllergyTypeResponse> {
  const query = useGetPatientAllergyOptions(
    patientId,
    { selectedAllergyId, ...ALLERGY_PAGE },
    { query: { enabled: enabled && !!patientId } },
  );
  return query;
}

const ALLERGY_CHANGES = ["patients", "allergy-types"] as const;

export function useAddPatientAllergy(): ReturnType<
  typeof useAddPatientAllergyMutation
> {
  return useAddPatientAllergyMutation({
    mutation: {
      meta: { invalidates: ALLERGY_CHANGES, error: "Could not add allergy" },
    },
  });
}

export function useUpdatePatientAllergy(): ReturnType<
  typeof useUpdatePatientAllergyMutation
> {
  return useUpdatePatientAllergyMutation({
    mutation: {
      meta: { invalidates: ALLERGY_CHANGES, error: "Could not update allergy" },
    },
  });
}

export function useRemovePatientAllergy(): ReturnType<
  typeof useDeletePatientAllergy
> {
  return useDeletePatientAllergy({
    mutation: {
      meta: { invalidates: ALLERGY_CHANGES, error: "Could not remove allergy" },
    },
  });
}
