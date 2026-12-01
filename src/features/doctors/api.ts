import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/features/auth/auth-provider";
import { hasRole } from "@/features/auth/permissions";
import type {
  AppointmentSettingsResponse,
  CreatedResponse,
  PagedResponseOfProviderResponse,
  PatientResponse,
  ProviderSummaryResponse,
  Query,
} from "@/lib/api";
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
import { addDays, toOffsetDateTime } from "@/lib/datetime";
import { APPOINTMENT_CHANGES, resourceKey } from "@/lib/query-client";
import type { BookAppointmentResult } from "./types";
import { freeSlotStarts, localDayOf, slotCount } from "./utils";

const FREE_SLOT_SEARCH_DAYS = 7;

export function fetchAppointmentSettings(): Promise<AppointmentSettingsResponse> {
  return getAppointmentSettings();
}

export function fetchProviderSummary(
  providerId: string,
): Promise<ProviderSummaryResponse> {
  return getProviderSummary(providerId);
}

export async function fetchBusyStarts(
  providerId: string,
  date: string,
): Promise<string[]> {
  const { busyStartTimes } = await getProviderBusySlots(providerId, { date });
  return busyStartTimes;
}

export async function fetchProviderBusyCount(
  providerId: string,
  today: string,
): Promise<{ busy: number; total: number } | null> {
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

async function fetchNextFreeSlot(providerId: string): Promise<string | null> {
  const summary = await orNull(() => fetchProviderSummary(providerId));
  if (!summary) return null;
  return resolveNextFreeSlot(
    providerId,
    summary.nextAvailableStart ?? null,
    Date.now(),
  );
}

export function useDirectory(
  clinicId: string,
): Query<PagedResponseOfProviderResponse> {
  const query = useSearchProviderDirectory({
    clinicId: clinicId || undefined,
    Page: 1,
    PageSize: 100,
  });
  return query;
}

export function useBusyStarts(
  providerId: string | undefined,
  date: string,
): Query<string[]> {
  const query = useGetProviderBusySlots(
    providerId ?? "",
    { date },
    {
      query: {
        enabled: !!providerId && !!date,
        select: (r) => r.busyStartTimes,
      },
    },
  );
  return query;
}

export function useNextFreeSlot(providerId: string): Query<string | null> {
  return useQuery({
    queryKey: resourceKey("providers", providerId, "next-free-slot"),
    queryFn: () => fetchNextFreeSlot(providerId),
  });
}

export function usePatient(id: string | undefined): Query<PatientResponse> {
  const query = useGetPatient(id ?? "", { query: { enabled: !!id } });
  return query;
}

export function useBookAppointment(): BookAppointmentResult {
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
    }): Promise<CreatedResponse> =>
      book.mutateAsync({
        data: {
          id: newId(),
          ...booking,
          appointmentDateTime: toOffsetDateTime(dateTime),
        },
      }),
  };
}

export function useCanViewProviderSchedule(providerId: string): boolean {
  const { user } = useAuth();
  return (
    hasRole(user, "admin") ||
    (hasRole(user, "doctor") && user?.provider?.id === providerId)
  );
}
