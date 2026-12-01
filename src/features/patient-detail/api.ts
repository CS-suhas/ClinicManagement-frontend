import { useAuth } from "@/features/auth/auth-provider";
import { hasRole } from "@/features/auth/permissions";
import {
  type searchAppointments,
  useSearchAppointments,
} from "@/lib/api/gen/appointments/appointments";

type AppointmentSearchPage = Awaited<ReturnType<typeof searchAppointments>>;

export type PatientAccess =
  | { state: "checking" }
  | { state: "denied" }
  | { state: "allowed"; readOnly: boolean };

function useHasSeenPatient(
  patientId: string,
  providerId: string,
  enabled: boolean,
): ReturnType<typeof useSearchAppointments<boolean>> {
  return useSearchAppointments(
    {
      PatientId: patientId,
      ProviderId: providerId,
      Page: 1,
      PageSize: 1,
    },
    { query: { enabled, select: (page) => page.totalCount > 0 } },
  );
}

export function usePatientAccess(patientId: string): PatientAccess {
  const { user } = useAuth();
  const providerId = user?.provider?.id ?? null;
  const ownRecord = hasRole(user, "admin") || user?.patient?.id === patientId;
  const scoped =
    user !== null && !ownRecord && hasRole(user, "doctor") && !!providerId;
  const check = useHasSeenPatient(patientId, providerId ?? "", scoped);

  if (!user) return { state: "checking" };
  if (ownRecord) return { state: "allowed", readOnly: false };
  if (!scoped) return { state: "denied" };
  if (check.isPending) return { state: "checking" };
  return check.data
    ? { state: "allowed", readOnly: true }
    : { state: "denied" };
}

export function usePatientAppointments(
  patientId: string,
  scopeProviderId: string | null,
): ReturnType<typeof useSearchAppointments<AppointmentSearchPage["items"]>> {
  return useSearchAppointments(
    {
      PatientId: patientId,
      ProviderId: scopeProviderId ?? undefined,
      Page: 1,
      PageSize: 50,
    },
    {
      query: {
        select: ({ items }) =>
          items.toSorted(
            (a, b) =>
              Date.parse(b.appointmentDateTime) -
              Date.parse(a.appointmentDateTime),
          ),
      },
    },
  );
}
