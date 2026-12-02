/**
 * Calendar dates in Bangladesh time — pure TypeScript, no Convex imports.
 *
 * Dates people type (date of birth, last donation) are "YYYY-MM-DD" calendar dates in Asia/Dhaka. Bangladesh has kept
 * UTC+6 all year since 2009 (no daylight saving), so a fixed offset is exact and needs no time-zone database.
 */

/** Asia/Dhaka is UTC+6 all year. A time-zone fact, not a product rule. */
const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;
export const DAY_MS = 24 * 60 * 60 * 1000;

function parts(date: string): [number, number, number] {
  return date.split('-').map(Number) as [number, number, number];
}

const ymd = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10);

/** The calendar date `days` days after `date` ("YYYY-MM-DD"; negative goes back). */
export function addDays(date: string, days: number): string {
  const [y, m, d] = parts(date);
  return ymd(y, m, d + days);
}

/** The same day `months` calendar months later — the last day of the month when it has no such day (31 Jan → 28 Feb). */
export function addMonths(date: string, months: number): string {
  const [y, m, d] = parts(date);
  const lastDay = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return ymd(y, m + months, Math.min(d, lastDay));
}

/** The Dhaka calendar date ("YYYY-MM-DD") of a timestamp. */
export function dhakaDate(timestamp: number): string {
  return new Date(timestamp + DHAKA_OFFSET_MS).toISOString().slice(0, 10);
}

/** The timestamp of 00:00 in Dhaka on `date` ("YYYY-MM-DD"). */
export function dhakaMidnight(date: string): number {
  const [y, m, d] = parts(date);
  return Date.UTC(y, m - 1, d) - DHAKA_OFFSET_MS;
}

/** 00:00 in Dhaka, `days` calendar days after `date`. */
export function dhakaMidnightAfter(date: string, days: number): number {
  return dhakaMidnight(date) + days * DAY_MS;
}

/** 00:00 in Dhaka on the first day of the calendar month that contains `timestamp` (for monthly limits). */
export function dhakaMonthStart(timestamp: number): number {
  const [y, m] = parts(dhakaDate(timestamp));
  return Date.UTC(y, m - 1, 1) - DHAKA_OFFSET_MS;
}

/** 00:00 in Dhaka on the calendar day that contains `timestamp` (for daily limits). */
export function dhakaDayStart(timestamp: number): number {
  return dhakaMidnight(dhakaDate(timestamp));
}

/** Minutes since 00:00 in Dhaka. */
function dhakaMinuteOfDay(timestamp: number): number {
  const d = new Date(timestamp + DHAKA_OFFSET_MS);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
}

/** A clock time "HH:mm", 00:00–23:59 (S-21's format; a donor's own quiet hours too — SCR-D05, Q-087). */
export const CLOCK_TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isClockTime(value: string): boolean {
  return CLOCK_TIME.test(value);
}

function minutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number) as [number, number];
  return h * 60 + m;
}

/**
 * Whether `timestamp` falls inside the quiet hours `start`–`end` ("HH:mm", Dhaka time; S-21). The start is inside and
 * the end is not; a window may pass midnight ("22:00"–"07:00"); start = end means no quiet hours.
 */
export function inQuietHours(timestamp: number, start: string, end: string): boolean {
  const from = minutes(start);
  const to = minutes(end);
  if (from === to) return false;
  const t = dhakaMinuteOfDay(timestamp);
  return from < to ? t >= from && t < to : t >= from || t < to;
}

/** `timestamp`, or — inside the quiet hours (S-21) — the end of them (the next `end` in Dhaka time). */
export function afterQuietHours(timestamp: number, start: string, end: string): number {
  if (!inQuietHours(timestamp, start, end)) return timestamp;
  const endToday = dhakaDayStart(timestamp) + minutes(end) * 60 * 1000;
  return endToday > timestamp ? endToday : endToday + DAY_MS;
}
