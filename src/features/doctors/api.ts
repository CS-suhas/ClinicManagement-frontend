import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/features/auth/auth-provider";
import { hasRole } from "@/features/auth/permissions";
import { newId, orNull } from "@/lib/api";
import { useBookAppointment as useBookAppointmentMutation } from "@/lib/api/gen/appointments/appointments";
import { useGetPatient } from "@/lib/api/gen/patients/patients";
import {
  getProviderBusySlots,
  getProviderSummary,
  useGetProviderBusySlots,
  useSearchProviderDirectory,
} from "@/lib/api/gen/providers/providers";
import { getAppointmentSettings } from "@/lib/api/gen/reference-data/reference-data";
import { addDays, toOffsetDateTime } from "@/lib/dates";
import { APPOINTMENT_CHANGES, resourceKey } from "@/lib/query-client";
import { freeSlotStarts, localDayOf, slotCount } from "./utils";

const FREE_SLOT_SEARCH_DAYS = 7;

export const fetchAppointmentSettings = () => getAppointmentSettings();

export const fetchProviderSummary = (providerId: string) =>
  getProviderSummary(providerId);

export async function fetchBusyStarts(providerId: string, date: string) {
  const { busyStartTimes } = await getProviderBusySlots(providerId, { date });
  return busyStartTimes;
}

export async function fetchProviderBusyCount(
  providerId: string,
  today: string,
) {
  try {
    const settings = await fetchAppointmentSettings();
    const busy = await fetchBusyStarts(providerId, today);
    return { busy: busy.length, total: slotCount(settings) };
  } catch {
    return null;
  }
}

export async function resolveNextFreeSlot(
  providerId: string,
  serverHint: string | null,
  now: number,
): Promise<string | null> {
  if (serverHint) return serverHint;
  try {
    const settings = await fetchAppointmentSettings();
    const today = localDayOf(now);
    for (let offset = 0; offset < FREE_SLOT_SEARCH_DAYS; offset++) {
      const day = addDays(today, offset);
      const busy = await fetchBusyStarts(providerId, day);
      const free = freeSlotStarts(settings, day, busy, now)[0];
      if (free) return free;
    }
    return null;
  } catch {
    return null;
  }
}

async function fetchNextFreeSlot(providerId: string) {
  const summary = await orNull(() => fetchProviderSummary(providerId));
  if (!summary) return null;
  return resolveNextFreeSlot(
    providerId,
    summary.nextAvailableStart ?? null,
    Date.now(),
  );
}

export const useDirectory = (clinicId: string) =>
  useSearchProviderDirectory({
    clinicId: clinicId || undefined,
    Page: 1,
    PageSize: 100,
  });

export const useBusyStarts = (providerId: string | undefined, date: string) =>
  useGetProviderBusySlots(
    providerId ?? "",
    { date },
    {
      query: {
        enabled: !!providerId && !!date,
        select: (r) => r.busyStartTimes,
      },
    },
  );

export function useNextFreeSlot(providerId: string) {
  return useQuery({
    queryKey: resourceKey("providers", providerId, "next-free-slot"),
    queryFn: () => fetchNextFreeSlot(providerId),
  });
}

export const usePatient = (id: string | undefined) =>
  useGetPatient(id ?? "", { query: { enabled: !!id } });

export function useBookAppointment() {
  const book = useBookAppointmentMutation({
    mutation: { meta: { invalidates: APPOINTMENT_CHANGES } },
  });
  return {
    isPending: book.isPending,
    mutateAsync: ({
      dateTime,
      ...booking
    }: {
      patientId: string;
      providerId: string;
      dateTime: string;
      reasonForVisit: string;
    }) =>
      book.mutateAsync({
        data: {
          id: newId(),
          ...booking,
          appointmentDateTime: toOffsetDateTime(dateTime),
        },
      }),
  };
}

export function useCanViewProviderSchedule(providerId: string) {
  const { user } = useAuth();
  return (
    hasRole(user, "admin") ||
    (hasRole(user, "doctor") && user?.provider?.id === providerId)
  );
}
