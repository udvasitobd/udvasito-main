/**
 * "Did the donation happen?" — specs SCR-M09, §6.3 `responses.recordOutcome`, §6.6 `confirmationPrompt`; PRD F-502,
 * §5.5; grilling G-19; Q-033. Pure TypeScript, no Convex imports (CLAUDE.md rule 10).
 *
 * - Asked of the family (about each donor who held a confirmed place) and of each such donor (about themselves).
 * - The prompt (NTF-10) comes S-19 after the later of the first contact shared and the end of the request (its close,
 *   or needed-by if that came first); one reminder S-19b later; never inside the quiet hours (S-21). "Not yet" is not
 *   a final answer.
 * - Only the donor's own "Yes, donated" sets their rest period (G-19): the date is today unless given, never later.
 * - A final answer can be changed for S-18 days ("Change (within 7 days)").
 */
import { stillComingOpen, type ResponseState } from './responses';
import type { Settings } from './settings';
import { afterQuietHours } from './time';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

export type Outcome = 'donated' | 'did_not_donate' | 'not_yet';

/** "Yes, donated" and "No" settle it; "Not yet" (or no answer) is asked again by the reminder. */
export function isFinal(outcome: Outcome | undefined): boolean {
  return outcome === 'donated' || outcome === 'did_not_donate';
}

/** Who held a confirmed place — and so had the contact details — can be asked about it (also one marked "not responding"). */
export function hasOutcomeToGive(state: ResponseState): boolean {
  return state === 'confirmed' || state === 'not_responding';
}

/**
 * When NTF-10 goes (Q-033): S-19 after the later of the first contact shared and the end of the request — its close,
 * or needed-by if that came first — moved out of the quiet hours (S-21). A request needed in three days is not asked
 * about the day after a donor said yes, and nobody is woken at night for it.
 */
export function confirmPromptAt(
  request: { neededBy: number; closedAt?: number },
  firstSharedAt: number,
  settings: Pick<Settings, 'confirmPromptHours' | 'quietHours'>,
): number {
  const ended = request.closedAt === undefined ? request.neededBy : Math.min(request.closedAt, request.neededBy);
  const at = Math.max(firstSharedAt, ended) + settings.confirmPromptHours * HOUR_MS;
  return afterQuietHours(at, settings.quietHours.start, settings.quietHours.end);
}

/** The one reminder, S-19b after the prompt (outside the quiet hours). */
export function confirmReminderAt(
  promptedAt: number,
  settings: Pick<Settings, 'confirmReminderHours' | 'quietHours'>,
): number {
  const at = promptedAt + settings.confirmReminderHours * HOUR_MS;
  return afterQuietHours(at, settings.quietHours.start, settings.quietHours.end);
}

/** A request an admin removed, or one merged into another, asks nobody (Q-033). */
export function asksAboutDonation(closeReason: string | undefined): boolean {
  return closeReason !== 'removed' && closeReason !== 'merged';
}

/** A final answer can be changed for S-18 days after it was given; "Not yet" always (SCR-M09 "Change", Q-033). */
export function canChangeOutcome(
  outcome: Outcome | undefined,
  answeredAt: number | undefined,
  now: number,
  settings: Pick<Settings, 'contactVisibleAfterCloseDays'>,
): boolean {
  if (!isFinal(outcome) || answeredAt === undefined) return true;
  return now < answeredAt + settings.contactVisibleAfterCloseDays * DAY_MS;
}

/** The donation date counts from the day the donor was confirmed for this request up to today ("YYYY-MM-DD"). */
export function donationDateFits(date: string, confirmedDate: string, today: string): boolean {
  return date >= confirmedDate && date <= today;
}

/**
 * A confirmed donor who left their last "Still coming?" unanswered and has not said they donated: once another donor
 * of the same request confirms a donation, this counts as one no-show (PRD §5.5, S-37 — ranking only).
 */
export function silentNoShow(response: {
  state: ResponseState;
  stillComingAskedAt?: number;
  stillComingAnsweredAt?: number;
  outcomeDonor?: Outcome;
}): boolean {
  return response.state === 'confirmed' && stillComingOpen(response) && response.outcomeDonor !== 'donated';
}
