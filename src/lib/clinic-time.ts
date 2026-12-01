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
