import { useMutation, useQuery } from "@tanstack/react-query";
import { useAuth } from "@/features/auth/auth-provider";
import { pageQuery, usePagedList } from "@/hooks/use-paged-list";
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
import { groupVisitsByPatient, type PatientVisits } from "./utils";

const APPOINTMENT_PAGE_SIZE = 200;
const ALLERGY_PAGE = { Page: 1, PageSize: 100 };

export function usePatientList() {
  return usePagedList((page) => getSearchPatientsQueryOptions(pageQuery(page)));
}

export function useProviderRoster(providerId: string | null) {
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

export function usePatientVisits(patientIds: string[]) {
  return useQuery({
    queryKey: resourceKey("appointments", "all"),
    queryFn: fetchAllAppointments,
    enabled: patientIds.length > 0,
    select: (appointments): Map<string, PatientVisits> =>
      groupVisitsByPatient(appointments, patientIds, Date.now()),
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
  return (id: string | undefined, values: PatientForm) =>
    id
      ? update.mutateAsync({ id, data: { id, ...values } })
      : create.mutateAsync({ data: { id: newId(), ...values } });
}

async function deletePatient(id: string) {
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

export function useDeletePatient() {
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

export function usePatientSummary(patientId: string, enabled = true) {
  const { user } = useAuth();
  return useQuery({
    queryKey: resourceKey("patients", patientId, "summary", user?.subject),
    queryFn: () =>
      user ? loadPatientSummary(patientId) : hiddenPatientSummary,
    enabled,
  });
}

export function useAllergySeverities() {
  return useGetAllergySeverities({
    query: { staleTime: Number.POSITIVE_INFINITY },
  });
}

export function usePatientAllergyList(patientId: string, enabled: boolean) {
  return useSearchPatientAllergies(patientId, ALLERGY_PAGE, {
    query: { enabled: enabled && !!patientId, select: (page) => page.items },
  });
}

export function usePatientAllergyOptions(
  patientId: string,
  selectedAllergyId: string | undefined,
  enabled: boolean,
) {
  return useGetPatientAllergyOptions(
    patientId,
    { selectedAllergyId, ...ALLERGY_PAGE },
    { query: { enabled: enabled && !!patientId } },
  );
}

const ALLERGY_CHANGES = ["patients", "allergy-types"] as const;

export const useAddPatientAllergy = () =>
  useAddPatientAllergyMutation({
    mutation: {
      meta: { invalidates: ALLERGY_CHANGES, error: "Could not add allergy" },
    },
  });

export const useUpdatePatientAllergy = () =>
  useUpdatePatientAllergyMutation({
    mutation: {
      meta: { invalidates: ALLERGY_CHANGES, error: "Could not update allergy" },
    },
  });

export const useRemovePatientAllergy = () =>
  useDeletePatientAllergy({
    mutation: {
      meta: { invalidates: ALLERGY_CHANGES, error: "Could not remove allergy" },
    },
  });
