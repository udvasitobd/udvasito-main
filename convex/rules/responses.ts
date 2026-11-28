/**
 * A donor's answer to a request — specs §6.3 `responses.accept` / `decline`, PRD §5.5. Pure TypeScript, no Convex
 * imports (CLAUDE.md rule 10).
 *
 * - Only a donor who has not answered yet can answer (`notified` / `opened`).
 * - Accepting re-checks the rules at that moment: a live donor profile, the right group, platelet opt-in, age and the
 *   donation interval. The reasons are the `ERR_NOT_ELIGIBLE` reasons of specs §6.7.
 * - The first `unitsNeeded + S-12` donors are confirmed; later ones wait on standby.
 * - A confirmed slot's contact details stay visible until S-18 days after the request closes; while it is open, the
 *   latest possible close is the auto-close time (S-17 after needed-by).
 * - A confirmed donor is asked "Still coming?" (S-15, S-15c, answer window S-16); one who withdraws, is marked "not
 *   responding" or stays silent is replaced: the first standby donor moves up, else the next wave runs now, else the
 *   escalation (PRD §5.5–§5.6, Q-031).
 */
import { groupsFor, type BloodGroup, type RequestGroup } from './compatibility';
import { canDonate, type Component, type DonationHistory } from './eligibility';
import type { Urgency } from './request';
import type { Settings } from './settings';

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

export type ResponseState =
  'notified' | 'opened' | 'accepted' | 'confirmed' | 'standby' | 'declined' | 'withdrew' | 'not_responding';

export function canAnswer(state: ResponseState): boolean {
  return state === 'notified' || state === 'opened';
}

export type NotEligible =
  | { reason: 'notLive' }
  | { reason: 'group' }
  | { reason: 'platelets' }
  | { reason: 'age'; min: number; max: number }
  | { reason: 'cooldown'; date: number };

export type AcceptingDonor = DonationHistory & {
  live: boolean;
  bloodGroup: BloodGroup | 'unknown';
  plateletOptIn: boolean;
  /** "YYYY-MM-DD" from the profile. */
  dateOfBirth: string;
};

/** Null when the donor may accept now; otherwise why not. */
export function whyNotEligible(
  donor: AcceptingDonor,
  request: { bloodGroup: RequestGroup; component: Component },
  now: number,
  settings: Settings,
): NotEligible | null {
  if (!donor.live) return { reason: 'notLive' };
  const { exact } = groupsFor(request.bloodGroup, request.component, false, settings);
  if (donor.bloodGroup === 'unknown' || !exact.includes(donor.bloodGroup)) return { reason: 'group' };
  if (request.component === 'platelets' && !donor.plateletOptIn) return { reason: 'platelets' };
  const result = canDonate(donor, request.component, now, settings, donor.dateOfBirth);
  if (result.ok) return null;
  if (result.reason === 'interval') return { reason: 'cooldown', date: result.date ?? now };
  return { reason: 'age', min: settings.minAge, max: settings.maxDonorAge };
}

/** Confirmed while fewer than `unitsNeeded + S-12` donors are confirmed (the extra slot covers a no-show). */
export function slotFor(
  confirmedSoFar: number,
  unitsNeeded: number,
  settings: Pick<Settings, 'extraConfirmedSlots'>,
): 'confirmed' | 'standby' {
  return confirmedSoFar < unitsNeeded + settings.extraConfirmedSlots ? 'confirmed' : 'standby';
}

/** `requests.unitsConfirmed` never counts the extra slot. */
export function unitsCovered(confirmed: number, unitsNeeded: number): number {
  return Math.min(confirmed, unitsNeeded);
}

/** When a confirmed slot's contact details stop showing (S-18 after close; an open request: after auto-close). */
export function contactExpiry(
  request: { neededBy: number; closedAt?: number },
  now: number,
  settings: Pick<Settings, 'autoCloseAfterNeededHours' | 'contactVisibleAfterCloseDays'>,
): number {
  const closesAt = request.closedAt ?? Math.max(request.neededBy, now) + settings.autoCloseAfterNeededHours * HOUR_MS;
  return closesAt + settings.contactVisibleAfterCloseDays * DAY_MS;
}

/** "Donated recently" while declining (SCR-D04): the later of the known and the new date counts. */
export function laterDonation(current: string | undefined, donated: string): string {
  return current !== undefined && current > donated ? current : donated;
}

/**
 * When to ask a confirmed donor "Still coming?" (PRD §5.5, Q-031): S-15 after the confirmation ("now" value for "Now"
 * requests) and S-15c before needed-by, earliest first. A time not after the confirmation is dropped, and so is one
 * inside the answer window (S-16) of the check before it — a donor is never asked twice within minutes.
 */
export function stillComingTimes(
  confirmedAt: number,
  request: { neededBy: number; urgency: Urgency },
  settings: Pick<Settings, 'stillComingAfterMin' | 'stillComingBeforeNeededMin' | 'stillComingAnswerMin'>,
): number[] {
  const afterMin = settings.stillComingAfterMin[request.urgency === 'now' ? 'now' : 'other'];
  const candidates = [confirmedAt + afterMin * MINUTE_MS, stillComingBeforeNeeded(request.neededBy, settings)].sort(
    (a, b) => a - b,
  );
  const window = settings.stillComingAnswerMin * MINUTE_MS;
  const times: number[] = [];
  for (const at of candidates) {
    const before = times[times.length - 1];
    if (at <= confirmedAt || (before !== undefined && at < before + window)) continue;
    times.push(at);
  }
  return times;
}

/** The check that belongs to needed-by (S-15c before it): it moves when needed-by changes (Q-032). */
export function stillComingBeforeNeeded(
  neededBy: number,
  settings: Pick<Settings, 'stillComingBeforeNeededMin'>,
): number {
  return neededBy - settings.stillComingBeforeNeededMin * MINUTE_MS;
}

/** Asked "Still coming?" and not answered since that question (each check is its own question, Q-031). */
export function stillComingOpen(response: { stillComingAskedAt?: number; stillComingAnsweredAt?: number }): boolean {
  const asked = response.stillComingAskedAt;
  if (asked === undefined) return false;
  return response.stillComingAnsweredAt === undefined || response.stillComingAnsweredAt < asked;
}

/** The standby donor who moves up first: the earliest "yes", then the earliest alert. */
export function firstInLine<T extends { acceptedAt?: number; notifiedAt: number }>(
  standby: readonly T[],
): T | undefined {
  return [...standby].sort(
    (a, b) =>
      (a.acceptedAt ?? Number.MAX_SAFE_INTEGER) - (b.acceptedAt ?? Number.MAX_SAFE_INTEGER) ||
      a.notifiedAt - b.notifiedAt,
  )[0];
}

export type Replacement =
  { kind: 'promote' } | { kind: 'wave'; wave: number } | { kind: 'escalate' } | { kind: 'none' };

/**
 * What replaces a confirmed donor who dropped out (PRD §5.5–§5.6, specs §6.6, Q-031), decided after the request's
 * coverage was updated: the first standby donor moves up; else, while the request searches, the next wave runs now;
 * after the last wave, the escalation. `backup` (silence at "Still coming?": the donor stays confirmed) also searches
 * a covered request; the escalation only happens on a live one (it needs no donor confirmed).
 */
export function replacementFor(
  request: { status: 'live' | 'covered' | 'closed'; wave: number; bloodGroup: RequestGroup },
  hasStandby: boolean,
  backup: boolean,
  settings: Pick<Settings, 'waveCount'>,
): Replacement {
  if (request.status === 'closed') return { kind: 'none' };
  if (hasStandby) return { kind: 'promote' };
  if (request.status !== 'live' && !backup) return { kind: 'none' };
  if (request.bloodGroup !== 'not_sure' && request.wave < settings.waveCount)
    return { kind: 'wave', wave: request.wave + 1 };
  return request.status === 'live' ? { kind: 'escalate' } : { kind: 'none' };
}

/** `noShowAt` with a no-show now; only the S-37 window is kept (the ranking never looks further back). */
export function withNoShow(
  noShowAt: readonly number[],
  now: number,
  settings: Pick<Settings, 'noShowPenalty'>,
): number[] {
  const since = now - settings.noShowPenalty.days * DAY_MS;
  return [...noShowAt.filter((at) => at > since && at <= now), now];
}
