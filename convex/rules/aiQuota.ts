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

/** 00:00 in America/Los_Angeles on `date` ("YYYY-MM-DD"), as UTC ms: 07:00 UTC in summer time, else 08:00. */
function pacificMidnight(date: string): number {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  const summer = Date.UTC(year, month - 1, day, 7);
  return pacificDate(summer) === date && pacificDate(summer - 1) !== date ? summer : summer + HOUR_MS;
}

/** The quota day holding `timestamp`: its start and the next reset (exclusive), UTC ms (SCR-A07 "calls today"). */
export function pacificDayBounds(timestamp: number): { start: number; end: number } {
  const today = pacificDate(timestamp);
  const [year, month, day] = today.split('-').map(Number) as [number, number, number];
  const tomorrow = new Date(Date.UTC(year, month - 1, day + 1)).toISOString().slice(0, 10);
  return { start: pacificMidnight(today), end: pacificMidnight(tomorrow) };
}

/**
 * PRD §6.3 for one model's day: under the cut-off (`aiFallbackPct`, 80 %) every AI feature works as switched;
 * from it the lower-priority features use their non-AI version and intake carries on; at the limit nothing calls AI.
 */
export type AiQuotaState = 'under' | 'over' | 'full';
export function aiQuotaState(used: number, limit: number, fallbackPct: number): AiQuotaState {
  if (limit <= 0 || used >= limit) return 'full';
  return used * 100 >= limit * fallbackPct ? 'over' : 'under';
}
