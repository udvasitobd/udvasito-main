/**
 * Request lifecycle rules (PRD §5.6, specs §6.2 / §6.6, Q-032): when an open request closes by itself, and until when
 * the family can reopen a request they closed. Pure: no Convex imports.
 */
import type { Settings } from './settings';

const HOUR_MS = 60 * 60 * 1000;

/** Auto-close (`expired`): S-17 after needed-by. */
export function autoCloseAt(neededBy: number, settings: Pick<Settings, 'autoCloseAfterNeededHours'>): number {
  return neededBy + settings.autoCloseAfterNeededHours * HOUR_MS;
}

/** Closings the family can undo: their own two taps, not an auto-close or a moderator's removal (Q-032). */
const REOPENABLE: ReadonlySet<string> = new Set(['fulfilled', 'not_needed']);

/**
 * Until when "Reopen request" works (S-34): that long after the family closed it themselves, and never once needed-by
 * has passed — a new request is the way then (Q-032). Never after a moderator hid it. `null` = it cannot be reopened.
 */
export function reopenUntil(
  request: { status: string; closeReason?: string; closedAt?: number; neededBy: number; hiddenByModerator?: boolean },
  settings: Pick<Settings, 'reopenWindowHours'>,
): number | null {
  if (request.status !== 'closed' || request.closedAt === undefined || request.hiddenByModerator === true) return null;
  if (request.closeReason === undefined || !REOPENABLE.has(request.closeReason)) return null;
  return Math.min(request.closedAt + settings.reopenWindowHours * HOUR_MS, request.neededBy);
}

export function canReopen(
  request: Parameters<typeof reopenUntil>[0],
  now: number,
  settings: Pick<Settings, 'reopenWindowHours'>,
): boolean {
  const until = reopenUntil(request, settings);
  return until !== null && now < until;
}
