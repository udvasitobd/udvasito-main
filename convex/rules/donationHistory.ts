/**
 * Donation history and milestones (F-506, US-D12, SCR-D06, Q-083) — pure: which answers are donations, the day of
 * each, the group shown, the order, and the milestone badges. No Convex imports.
 */
import type { BloodGroup, RequestGroup } from './compatibility';
import type { Outcome } from './outcomes';
import { dhakaDate } from './time';

/**
 * PRD F-506: the badges for a donor's 1st, 5th, 10th and 25th confirmed donation. Milestones, not a matching rule,
 * limit or timer — so a constant here, not a settings row (Q-083).
 */
export const DONATION_MILESTONES = [1, 5, 10, 25] as const;

export type Milestone = { count: number; earned: boolean; left: number };

/** Each badge: earned, or how many donations are still to go. */
export function donationMilestones(total: number): Milestone[] {
  return DONATION_MILESTONES.map((count) => ({ count, earned: total >= count, left: Math.max(0, count - total) }));
}

/**
 * The answer states that can hold "Yes, I donated": confirmed, and confirmed later marked not responding or
 * withdrawn (an answer is only given on a confirmed or not-responding place, PRD §5.5).
 */
export const DONATION_STATES = ['confirmed', 'not_responding', 'withdrew'] as const;

/** An answer "Yes, I donated" — the only answer that is a donation. */
export function isDonation(outcome: Outcome | undefined): boolean {
  return outcome === 'donated';
}

/** The day the donor gave: the date they chose, else the Dhaka day they answered. */
export function donationDay(donatedOn: string | undefined, answeredAt: number): string {
  return donatedOn ?? dhakaDate(answeredAt);
}

/**
 * The place in the list: as donors saw it (the hospital, the typed place or the thana); on a request a moderator hid,
 * the hospital or the thana — never the place typed on it.
 */
export function historyPlace<T>(
  names: { place: T; area: T },
  request: { hiddenByModerator: boolean; hospitalId?: unknown },
): T {
  return request.hiddenByModerator && request.hospitalId === undefined ? names.area : names.place;
}

/** The blood the donor gave: their own group; while theirs is unknown, the request's when it named one. */
export function donatedGroup(donor: BloodGroup | 'unknown', request: RequestGroup): BloodGroup | null {
  if (donor !== 'unknown') return donor;
  return request === 'any' || request === 'not_sure' ? null : request;
}

/** Newest first: the later day, then the later answer. Returns a new array. */
export function newestFirst<T extends { date: string; answeredAt: number }>(rows: readonly T[]): T[] {
  return [...rows].sort((a, b) => (a.date === b.date ? b.answeredAt - a.answeredAt : a.date < b.date ? 1 : -1));
}
