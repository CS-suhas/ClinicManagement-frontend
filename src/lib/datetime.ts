import { addDays as addDaysToDate, format, isValid, parseISO } from "date-fns";

/**
 * Clinic hours and calendar days are wall-clock times in the clinic's time zone
 * (the API's `clinicTimeZone`), not the browser's. Everything that turns an
 * instant into a day or a clock time, or a wall-clock time into an instant,
 * goes through here so the app shows the same schedule wherever it is opened.
 */
export const CLINIC_TIME_ZONE = "Asia/Colombo";

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

const partsFormat = new Intl.DateTimeFormat("en-US", {
  timeZone: CLINIC_TIME_ZONE,
  hourCycle: "h23",
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "numeric",
  minute: "numeric",
  second: "numeric",
});

type WallClock = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

function wallClockOf(ms: number): WallClock {
  const parts: Record<string, number> = {};
  for (const part of partsFormat.formatToParts(ms))
    if (part.type !== "literal") parts[part.type] = Number(part.value);
  return parts as WallClock;
}

/** The clinic zone's offset from UTC at the given instant, in ms. */
export function clinicOffsetMs(ms: number): number {
  const w = wallClockOf(ms);
  const wallMs = Date.UTC(
    w.year,
    w.month - 1,
    w.day,
    w.hour,
    w.minute,
    w.second,
  );
  return wallMs - (ms - (((ms % 1000) + 1000) % 1000));
}

/** "YYYY-MM-DD" of the clinic day the instant falls on. */
export function clinicDateKey(ms: number): string {
  const w = wallClockOf(ms);
  return `${w.year}-${pad(w.month)}-${pad(w.day)}`;
}

/** Minutes past midnight on the clinic's wall clock. */
export function clinicMinutesOfDay(ms: number): number {
  const w = wallClockOf(ms);
  return w.hour * 60 + w.minute;
}

/** "YYYY-MM-DDTHH:mm" on the clinic's wall clock, for datetime-local inputs. */
export function clinicWallClock(ms: number): string {
  const w = wallClockOf(ms);
  return `${clinicDateKey(ms)}T${pad(w.hour)}:${pad(w.minute)}`;
}

function formatOffset(offsetMs: number): string {
  const minutes = Math.round(offsetMs / 60_000);
  const sign = minutes < 0 ? "-" : "+";
  const abs = Math.abs(minutes);
  return `${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}

/**
 * ISO 8601 instant, with the clinic's offset, for a clinic wall-clock time
 * given as "YYYY-MM-DDTHH:mm" (seconds optional).
 */
export function clinicWallToIso(local: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/.exec(
    local,
  );
  if (!match) return "";
  const [, y, mo, d, h, mi, s = "0"] = match;
  const wallMs = Date.UTC(+y, +mo - 1, +d, +h, +mi, +s);
  const offset = clinicOffsetMs(wallMs - clinicOffsetMs(wallMs));
  return `${y}-${mo}-${d}T${h}:${mi}:${pad(+s)}${formatOffset(offset)}`;
}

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

export function formatDate(iso: string): string {
  return iso
    ? new Date(iso).toLocaleDateString(undefined, {
        dateStyle: "medium",
        timeZone: CLINIC_TIME_ZONE,
      })
    : "";
}

export function formatDateTime(iso: string): string {
  return iso
    ? new Date(iso).toLocaleString(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: CLINIC_TIME_ZONE,
      })
    : "";
}

export function toDateTimeLocal(iso: string): string {
  return iso ? clinicWallClock(Date.parse(iso)) : "";
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const timeZone = CLINIC_TIME_ZONE;
const timeFormat = new Intl.DateTimeFormat(undefined, {
  timeStyle: "short",
  timeZone,
});
const weekdayFormat = new Intl.DateTimeFormat(undefined, {
  weekday: "short",
  timeZone,
});
const dateFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeZone,
});
const absoluteFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone,
});

const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });

export function formatAbsolute(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : absoluteFormat.format(date);
}

export function formatTime(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : timeFormat.format(date);
}

export function formatRelative(iso: string, now: number): string {
  const target = new Date(iso);
  if (Number.isNaN(target.getTime())) return "";
  const diff = target.getTime() - now;
  const time = timeFormat.format(target);

  if (Math.abs(diff) < HOUR) {
    const minutes = Math.round(diff / MINUTE);
    if (minutes === 0) return "now";
    return diff > 0 ? `in ${minutes} min` : `${-minutes} min ago`;
  }
  if (clinicDateKey(target.getTime()) === clinicDateKey(now))
    return `today ${time}`;
  if (Math.abs(diff) < 7 * DAY)
    return `${weekdayFormat.format(target)} ${time}`;
  return dateFormat.format(target);
}

export function formatSpan(iso: string, now: number): string {
  const target = new Date(iso);
  if (Number.isNaN(target.getTime())) return "";
  const diff = target.getTime() - now;
  const abs = Math.abs(diff);
  if (abs < HOUR) return formatRelative(iso, now);
  if (abs < DAY) return rtf.format(Math.round(diff / HOUR), "hour");
  if (abs < 14 * DAY) return rtf.format(Math.round(diff / DAY), "day");
  if (abs < 60 * DAY) return rtf.format(Math.round(diff / (7 * DAY)), "week");
  if (abs < 365 * DAY)
    return rtf.format(Math.round(diff / (30 * DAY)), "month");
  return dateFormat.format(target);
}

export function startsSoon(
  iso: string,
  now: number,
  windowMs = 15 * MINUTE,
): boolean {
  const diff = Date.parse(iso) - now;
  return diff >= 0 && diff <= windowMs;
}

export function formatDayOnly(iso: string): string {
  return iso ? dateFormat.format(new Date(iso)) : "";
}

export function ageInYears(dateOfBirth: string, now: number): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)) return null;
  const birth = parseISO(dateOfBirth);
  if (!isValid(birth)) return null;
  const today = clinicDateKey(now);
  if (dateOfBirth > today) return null;
  const years = Number(today.slice(0, 4)) - Number(dateOfBirth.slice(0, 4));
  return today.slice(5) < dateOfBirth.slice(5) ? years - 1 : years;
}
