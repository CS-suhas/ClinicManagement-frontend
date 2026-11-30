import { addDays as addDaysToDate, format, parseISO } from "date-fns";
import { clinicWallToIso } from "./clinic-time";

export const addDays = (date: string, days: number) =>
  format(addDaysToDate(parseISO(date), days), "yyyy-MM-dd");

/** Start of the given "YYYY-MM-DD" day in the clinic's time zone. */
export const localMidnightIso = (date: string) =>
  clinicWallToIso(`${date}T00:00`);

/** Instant for a "YYYY-MM-DDTHH:mm" clinic wall-clock time. */
export const toOffsetDateTime = (local: string) =>
  clinicWallToIso(local.slice(0, 16));
