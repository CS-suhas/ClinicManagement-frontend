import { addDays as addDaysToDate, format, parseISO } from "date-fns";
import { clinicWallToIso } from "./clinic-time";

export function addDays(date: string, days: number): string {
  return format(addDaysToDate(parseISO(date), days), "yyyy-MM-dd");
}

/** Start of the given "YYYY-MM-DD" day in the clinic's time zone. */
export function localMidnightIso(date: string): string {
  return clinicWallToIso(`${date}T00:00`);
}

/** Instant for a "YYYY-MM-DDTHH:mm" clinic wall-clock time. */
export function toOffsetDateTime(local: string): string {
  return clinicWallToIso(local.slice(0, 16));
}
