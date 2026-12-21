/**
 * Pausing requests — specs SCR-D01, VAL-20, §6.3 `donors.setAvailability`, §6.6 hourly cron; PRD F-602; story D05;
 * Q-034. Pure TypeScript, no Convex imports (CLAUDE.md rule 10).
 *
 * - A pause runs until a date from tomorrow to 180 days ahead (VAL-20); "1 week" and "1 month" are such dates.
 * - "Paused until 5 Dec" means requests come again on 5 Dec: the pause ends that morning, when the quiet hours (S-21)
 *   end, so the "Your pause has ended" alert (NTF-13) never arrives at night. The hourly cron finds it within the hour.
 */
import type { Settings } from './settings';
import { addDays, addMonths, afterQuietHours, dhakaMidnight } from './time';

export type PauseLength = 'week' | 'month';

/** The date a "1 week" or "1 month" pause runs until. */
export function pauseUntilDate(length: PauseLength, today: string): string {
  return length === 'week' ? addDays(today, 7) : addMonths(today, 1);
}

/** When a pause until `date` ends: that morning, at the end of the quiet hours (00:00 when there are none). */
export function pauseEndsAt(date: string, settings: Pick<Settings, 'quietHours'>): number {
  return afterQuietHours(dhakaMidnight(date), settings.quietHours.start, settings.quietHours.end);
}

/** A pause whose end has come (a pause without an end is over too — it should not exist). */
export function pauseOver(donor: { availability: string; pausedUntil?: number }, now: number): boolean {
  return donor.availability === 'paused' && (donor.pausedUntil === undefined || donor.pausedUntil <= now);
}
