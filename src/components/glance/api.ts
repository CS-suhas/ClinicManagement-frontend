import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/features/auth/auth-provider";
import { hasRole } from "@/features/auth/permissions";
import type { CurrentUser } from "@/features/auth/schemas";
import { useClinicSummary } from "@/features/clinics/api";
import {
  fetchProviderBusyCount,
  fetchProviderSummary,
  resolveNextFreeSlot,
} from "@/features/doctors/api";
import { localDayOf } from "@/features/doctors/utils";
import { usePatientSummary } from "@/features/patients/api";
import type { Query } from "@/lib/api";
import {
  type ClinicResponse,
  isForbidden,
  orNull,
  type ProviderResponse,
} from "@/lib/api";
import { getAllergyTypePatients } from "@/lib/api/gen/allergy-types/allergy-types";
import { getProviderPatientRoster } from "@/lib/api/gen/providers/providers";
import { resourceKey } from "@/lib/query-client";

export type DoctorGlance = {
  provider: ProviderResponse | null;
  clinic: ClinicResponse | null;
  todayAppointmentCount: number | null;
  todaySlots: { busy: number; total: number } | null;
  nextAvailableStart: string | null;
  patientCount: number | null;
};

export const usePatientGlance = usePatientSummary;

export const useClinicGlance = useClinicSummary;

async function loadDoctorGlance(
  providerId: string,
  user: CurrentUser | null,
): Promise<DoctorGlance> {
  const data = await orNull(() => fetchProviderSummary(providerId));
  const provider = data?.provider ?? null;
  const clinicId = provider?.clinicId ?? null;
  const seesSchedule =
    hasRole(user, "admin") ||
    (hasRole(user, "doctor") && user?.provider?.id === providerId) ||
    (clinicId !== null && !!user?.clinicAdminOf.includes(clinicId));
  const now = Date.now();
  const [todaySlots, patientCount, nextAvailableStart] = await Promise.all([
    data ? fetchProviderBusyCount(providerId, localDayOf(now)) : null,
    seesSchedule
      ? orNull(
          () =>
            getProviderPatientRoster(providerId, {
              Page: 1,
              PageSize: 1,
            }).then((roster) => roster.totalCount),
          isForbidden,
        )
      : null,
    data ? resolveNextFreeSlot(providerId, data.nextAvailableStart, now) : null,
  ]);
  return {
    provider,
    clinic: data?.clinic ?? null,
    todayAppointmentCount: seesSchedule
      ? (data?.todayAppointmentCount ?? null)
      : null,
    todaySlots,
    nextAvailableStart,
    patientCount,
  };
}

export function useDoctorGlance(
  providerId: string,
  enabled: boolean,
): Query<DoctorGlance> {
  const { user } = useAuth();
  return useQuery({
    queryKey: resourceKey(
      "providers",
      providerId,
      "glance",
      user?.subject,
      user?.roles,
      user?.provider?.id,
      user?.clinicAdminOf,
    ),
    queryFn: () => loadDoctorGlance(providerId, user),
    enabled,
  });
}

async function loadAllergyPatientCount(
  allergyId: string,
): Promise<{ patientCount: number } | null> {
  const patients = await orNull(
    () => getAllergyTypePatients(allergyId),
    isForbidden,
  );
  return patients && { patientCount: patients.length };
}

export function useAllergyGlance(
  allergyId: string,
  enabled: boolean,
): Query<{ patientCount: number } | null> {
  const { user } = useAuth();
  const allowed = hasRole(user, "admin", "clinicadmin", "doctor");
  return useQuery({
    queryKey: resourceKey(
      "allergy-types",
      allergyId,
      "glance",
      user?.subject,
      allowed,
    ),
    queryFn: () => loadAllergyPatientCount(allergyId),
    enabled: enabled && allowed,
  });
}
