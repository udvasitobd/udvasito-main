/**
 * Helpful reminders (F-505, US-D11, Q-084) — pure: who gets NTF-11 "You can donate again from today" and NTF-12
 * "Still available to donate?", when the Donate tab asks, and when a reminder may arrive. No Convex imports.
 */
import { addDays, afterQuietHours, dhakaDate, dhakaMidnight } from './time';

export type ReminderDonor = {
  live: boolean;
  availability: 'available' | 'paused' | 'unavailable';
  availabilityConfirmedAt: number;
  eligibleFrom: number;
  availabilityNudgedAt?: number;
};

type Hours = { start: string; end: string };

/** Only donors who can get requests and said they are available — a pause or "Not available" is a recent choice. */
const reachable = (donor: ReminderDonor) => donor.live && donor.availability === 'available';

/** NTF-11: a live, available donor whose rest after a donation ends today (Dhaka) — the day the Donate tab names. */
export function eligibleAgainToday(donor: ReminderDonor, now: number): boolean {
  return reachable(donor) && donor.eligibleFrom > 0 && dhakaDate(donor.eligibleFrom) === dhakaDate(now);
}

/** NTF-11 when it goes: still live and available, and no new donation moved the day the job saw. */
export function eligibleAgainStillDue(donor: ReminderDonor, eligibleFrom: number): boolean {
  return reachable(donor) && donor.eligibleFrom === eligibleFrom;
}

/**
 * The first moment of the day an answer from `days` days ago became old (Dhaka): a confirmation before it is due for
 * "Still available?". The index range of the daily job (S-28).
 */
export function staleBefore(now: number, days: number): number {
  return dhakaMidnight(addDays(dhakaDate(now), 1 - days));
}

/**
 * The Donate tab asks "Still available to donate?" when a live, available donor has not confirmed or changed their
 * availability for S-28 days. Days of rest after a donation do not count: the clock starts again when they can give.
 */
export function askStillAvailable(donor: ReminderDonor, now: number, days: number): boolean {
  return reachable(donor) && Math.max(donor.availabilityConfirmedAt, donor.eligibleFrom) < staleBefore(now, days);
}

/**
 * NTF-12: the question is due and no nudge went in the last S-28 days — every S-28 days until they answer (an answer
 * clears `availabilityNudgedAt`).
 */
export function stillAvailableNudgeDue(donor: ReminderDonor, now: number, days: number): boolean {
  if (!askStillAvailable(donor, now, days)) return false;
  return donor.availabilityNudgedAt === undefined || donor.availabilityNudgedAt < staleBefore(now, days);
}

/**
 * A reminder never arrives in the quiet hours (S-21), nor in the donor's own: the first moment outside both (the end of
 * one can fall inside the other). When the two together cover the whole day, the end of the quiet hours S-21.
 */
export function reminderSendAt(now: number, quiet: Hours, donor: { quietStart: string; quietEnd: string }): number {
  let at = now;
  for (let pass = 0; pass < 4; pass++) {
    const next = afterQuietHours(afterQuietHours(at, quiet.start, quiet.end), donor.quietStart, donor.quietEnd);
    if (next === at) return at;
    at = next;
  }
  return afterQuietHours(now, quiet.start, quiet.end);
}
