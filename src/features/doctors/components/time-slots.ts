import { parseISO } from "date-fns";
import { clinicDateKey } from "@/lib/clinic-time";
import { addDays, toOffsetDateTime } from "@/lib/dates";
import type { AppointmentSettings } from "../schemas";
import {
  clockToMinutes,
  isWithinClinicHours,
  minutesToClock,
  overlapsBusyStart,
} from "../utils";

export type SlotPeriod = "Morning" | "Afternoon" | "Evening";

export type TimeSlot = {
  value: string;
  label: string;
  period: SlotPeriod;
  unavailable: boolean;
};

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

/** Key of a calendar day built by upcomingDays (a local-midnight Date). */
export function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** The next `count` clinic days, starting with today in the clinic's time zone. */
export function upcomingDays(count: number, from = new Date()): Date[] {
  const today = clinicDateKey(from.getTime());
  return Array.from({ length: count }, (_, i) => parseISO(addDays(today, i)));
}

function periodOf(minutes: number): SlotPeriod {
  return minutes < 12 * 60
    ? "Morning"
    : minutes < 17 * 60
      ? "Afternoon"
      : "Evening";
}

function labelOf(minutes: number): string {
  return new Date(
    2000,
    0,
    1,
    Math.floor(minutes / 60),
    minutes % 60,
  ).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

export function buildSlots(
  dateKey: string,
  settings: AppointmentSettings,
  bookedStarts: string[],
  now = new Date(),
): TimeSlot[] {
  const opening = clockToMinutes(settings.clinicOpeningTime);
  if (opening === null) return [];

  const duration = settings.appointmentDurationMinutes;
  const slots: TimeSlot[] = [];

  for (
    let minutes = opening;
    isWithinClinicHours(minutes, duration, settings);
    minutes += duration
  ) {
    const value = `${dateKey}T${minutesToClock(minutes)}`;
    const instant = toOffsetDateTime(value);
    slots.push({
      value,
      label: labelOf(minutes),
      period: periodOf(minutes),
      unavailable:
        overlapsBusyStart(instant, duration, bookedStarts) ||
        Date.parse(instant) <= now.getTime(),
    });
  }
  return slots;
}
