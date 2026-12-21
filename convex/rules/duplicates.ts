/**
 * Duplicate requests (F-208 warning, F-707 merge; PRD S-31; Q-076): which open request is probably the same patient,
 * whether two requests may be merged, and what happens to the donors' answers when they are. Pure: no Convex imports.
 */
import type { Component, RequestGroup } from './request';
import type { Settings } from './settings';

const HOUR_MS = 60 * 60 * 1000;

/** The facts the rules compare: the same area (real or practice), group, component and place. */
export type DuplicateFacts = {
  isDemo: boolean;
  bloodGroup: RequestGroup;
  component: Component;
  hospitalId?: string;
  upazilaId: string;
};

export type OpenFacts = DuplicateFacts & {
  id: string;
  status: 'live' | 'covered' | 'closed';
  hiddenByModerator: boolean;
  createdAt: number;
};

/** S-31: requests posted from this moment on can be "already posted". */
export function duplicateWindowStart(now: number, settings: Pick<Settings, 'duplicateWindowHours'>): number {
  return now - settings.duplicateWindowHours * HOUR_MS;
}

/**
 * Same place: the same hospital; without a hospital, also none on the other request and the same thana (a typed
 * place or a pin is too loose to compare by name).
 */
export function samePlace(a: Pick<DuplicateFacts, 'hospitalId' | 'upazilaId'>, b: typeof a): boolean {
  if (a.hospitalId !== undefined || b.hospitalId !== undefined) return a.hospitalId === b.hospitalId;
  return a.upazilaId === b.upazilaId;
}

const isOpen = (r: Pick<OpenFacts, 'status' | 'hiddenByModerator'>) => r.status !== 'closed' && !r.hiddenByModerator;

/**
 * The warning before posting (R12): the newest open request in the same area with the same blood group and place,
 * posted within S-31. A "Not sure" group never matches — there is nothing to compare.
 */
export function newestDuplicate<C extends OpenFacts>(
  draft: Omit<DuplicateFacts, 'component'>,
  candidates: readonly C[],
  now: number,
  settings: Pick<Settings, 'duplicateWindowHours'>,
): C | undefined {
  if (draft.bloodGroup === 'not_sure') return undefined;
  const since = duplicateWindowStart(now, settings);
  let best: C | undefined;
  for (const c of candidates) {
    if (!isOpen(c) || c.isDemo !== draft.isDemo || c.bloodGroup !== draft.bloodGroup) continue;
    if (!samePlace(draft, c) || c.createdAt < since) continue;
    if (!best || c.createdAt > best.createdAt) best = c;
  }
  return best;
}

export type MergeBlocker = 'same_request' | 'closed' | 'different';

/**
 * May `from` be merged into `into` (V06)? Both open and not hidden, two different requests, in the same area, with the
 * same group (never "Not sure"), component and place. The window is not checked: a volunteer may know better.
 */
export function mergeBlocker(from: OpenFacts, into: OpenFacts): MergeBlocker | null {
  if (from.id === into.id) return 'same_request';
  if (!isOpen(from) || !isOpen(into)) return 'closed';
  const alike =
    from.isDemo === into.isDemo &&
    from.bloodGroup !== 'not_sure' &&
    from.bloodGroup === into.bloodGroup &&
    from.component === into.component &&
    samePlace(from, into);
  return alike ? null : 'different';
}

/**
 * The merge suggestions on SCR-V03: other requests `request` could be merged with, posted within S-31 of it (either
 * side), newest first, at most `limit`.
 */
export function mergeSuggestions<C extends OpenFacts>(
  request: OpenFacts,
  candidates: readonly C[],
  settings: Pick<Settings, 'duplicateWindowHours'>,
  limit: number,
): C[] {
  const window = settings.duplicateWindowHours * HOUR_MS;
  return candidates
    .filter((c) => mergeBlocker(c, request) === null && Math.abs(c.createdAt - request.createdAt) <= window)
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, limit);
}

export type AnswerState =
  'notified' | 'opened' | 'accepted' | 'confirmed' | 'standby' | 'declined' | 'withdrew' | 'not_responding';

/**
 * How strong a donor's answer is: a confirmed place outranks standby, which outranks an open "yes"; any "yes" outranks
 * a "no" (declined, withdrew, not responding); and a "no" outranks an alert not yet answered (opened, notified) — a
 * donor who said no to one request for this patient is not shown as still deciding after a merge.
 */
export const ANSWER_RANK: Record<AnswerState, number> = {
  confirmed: 6,
  standby: 5,
  accepted: 4,
  declined: 3,
  withdrew: 3,
  not_responding: 3,
  opened: 2,
  notified: 1,
};

export type Answer = { id: string; donorProfileId: string; state: AnswerState };

/**
 * The donors' answers in a merge: every answer on `from` moves to `into`; a donor who answered both keeps the stronger
 * answer (a tie keeps the one on `into`) and the other is removed, so nobody holds two places for one patient.
 */
export function planAnswerMerge(
  fromAnswers: readonly Answer[],
  intoAnswers: readonly Answer[],
): { move: string[]; remove: string[] } {
  const onInto = new Map(intoAnswers.map((a) => [a.donorProfileId, a]));
  const move: string[] = [];
  const remove: string[] = [];
  for (const answer of fromAnswers) {
    const other = onInto.get(answer.donorProfileId);
    if (!other) move.push(answer.id);
    else if (ANSWER_RANK[answer.state] > ANSWER_RANK[other.state]) {
      remove.push(other.id);
      move.push(answer.id);
    } else remove.push(answer.id);
  }
  return { move, remove };
}

/** What the request that stays needs: the larger number of bags, and platelets for dengue if either said so. */
export function mergedNeeds(
  from: { unitsNeeded: number; isDengue: boolean },
  into: { unitsNeeded: number; isDengue: boolean },
): { unitsNeeded: number; isDengue: boolean } {
  return { unitsNeeded: Math.max(from.unitsNeeded, into.unitsNeeded), isDengue: from.isDengue || into.isDengue };
}
