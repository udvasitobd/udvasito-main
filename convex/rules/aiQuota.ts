/**
 * The AI quota day (schema `aiQuota.day`): the Gemini free tier resets at midnight Pacific time, so calls are counted
 * per calendar day in America/Los_Angeles. Pure TypeScript, no Convex imports, no time-zone database: US Pacific time
 * is UTC−8, and UTC−7 from the second Sunday of March 02:00 to the first Sunday of November 02:00 (local).
 */

const HOUR_MS = 60 * 60 * 1000;

/** The day of the month of the `n`-th Sunday of a month (month 0–11). */
function nthSunday(year: number, month: number, n: number): number {
  const firstWeekday = new Date(Date.UTC(year, month, 1)).getUTCDay();
  return 1 + ((7 - firstWeekday) % 7) + (n - 1) * 7;
}

/** The calendar date "YYYY-MM-DD" in America/Los_Angeles. */
export function pacificDate(timestamp: number): string {
  const year = new Date(timestamp).getUTCFullYear();
  // 02:00 PST = 10:00 UTC; 02:00 PDT = 09:00 UTC.
  const summerStart = Date.UTC(year, 2, nthSunday(year, 2, 2), 10);
  const summerEnd = Date.UTC(year, 10, nthSunday(year, 10, 1), 9);
  const offset = timestamp >= summerStart && timestamp < summerEnd ? -7 : -8;
  return new Date(timestamp + offset * HOUR_MS).toISOString().slice(0, 10);
}
