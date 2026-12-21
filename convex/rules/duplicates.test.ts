import { describe, expect, it } from 'vitest';

import {
  ANSWER_RANK,
  type Answer,
  duplicateWindowStart,
  mergeBlocker,
  mergedNeeds,
  mergeSuggestions,
  newestDuplicate,
  type OpenFacts,
  planAnswerMerge,
  samePlace,
} from './duplicates';
import { defaultSettings } from './settings';

const S = defaultSettings();
const HOUR = 60 * 60 * 1000;
/** 1 Dec 2026, 10:00 in Dhaka. */
const NOW = Date.UTC(2026, 11, 1, 4, 0);

const open = (overrides: Partial<OpenFacts> = {}): OpenFacts => ({
  id: 'r1',
  isDemo: false,
  bloodGroup: 'B+',
  component: 'whole_blood',
  hospitalId: 'h1',
  upazilaId: 'u1',
  status: 'live',
  hiddenByModerator: false,
  createdAt: NOW - HOUR,
  ...overrides,
});

describe('duplicateWindowStart (S-31)', () => {
  it('S-31 hours before now', () => {
    expect(duplicateWindowStart(NOW, S)).toBe(NOW - 24 * HOUR);
    expect(duplicateWindowStart(NOW, { duplicateWindowHours: 2 })).toBe(NOW - 2 * HOUR);
  });
});

describe('samePlace', () => {
  it('compares hospitals; without one on either side, the thana', () => {
    expect(samePlace({ hospitalId: 'h1', upazilaId: 'u1' }, { hospitalId: 'h1', upazilaId: 'u2' })).toBe(true);
    expect(samePlace({ hospitalId: 'h1', upazilaId: 'u1' }, { hospitalId: 'h2', upazilaId: 'u1' })).toBe(false);
    expect(samePlace({ hospitalId: 'h1', upazilaId: 'u1' }, { upazilaId: 'u1' })).toBe(false);
    expect(samePlace({ upazilaId: 'u1' }, { hospitalId: 'h1', upazilaId: 'u1' })).toBe(false);
    expect(samePlace({ upazilaId: 'u1' }, { upazilaId: 'u1' })).toBe(true);
    expect(samePlace({ upazilaId: 'u1' }, { upazilaId: 'u2' })).toBe(false);
  });
});

describe('newestDuplicate (F-208, R12)', () => {
  const draft = { isDemo: false, bloodGroup: 'B+' as const, hospitalId: 'h1', upazilaId: 'u1' };

  it('finds the newest open request with the same group and place within S-31', () => {
    const older = open({ id: 'old', createdAt: NOW - 5 * HOUR });
    const newer = open({ id: 'new', createdAt: NOW - HOUR, status: 'covered' });
    expect(newestDuplicate(draft, [older, newer], NOW, S)?.id).toBe('new');
    expect(newestDuplicate(draft, [newer, older], NOW, S)?.id).toBe('new');
  });

  it('matches whatever the component — the warning compares group and place only', () => {
    expect(newestDuplicate(draft, [open({ component: 'platelets' })], NOW, S)?.id).toBe('r1');
  });

  it('skips closed, hidden, other-area, other-group, other-place and too-old requests', () => {
    const skipped = [
      open({ status: 'closed' }),
      open({ hiddenByModerator: true }),
      open({ isDemo: true }),
      open({ bloodGroup: 'A+' }),
      open({ hospitalId: 'h2' }),
      open({ createdAt: NOW - 24 * HOUR - 1 }),
    ];
    expect(newestDuplicate(draft, skipped, NOW, S)).toBeUndefined();
    expect(newestDuplicate(draft, [open({ createdAt: NOW - 24 * HOUR })], NOW, S)?.id).toBe('r1'); // the edge counts
  });

  it('never matches "Not sure"', () => {
    expect(newestDuplicate({ ...draft, bloodGroup: 'not_sure' }, [open({ bloodGroup: 'not_sure' })], NOW, S)).toBe(
      undefined,
    );
  });

  it('without a hospital, matches requests without one in the same thana', () => {
    const noHospital = { ...draft, hospitalId: undefined };
    expect(newestDuplicate(noHospital, [open({ hospitalId: undefined })], NOW, S)?.id).toBe('r1');
    expect(newestDuplicate(noHospital, [open()], NOW, S)).toBeUndefined();
    expect(newestDuplicate(noHospital, [open({ hospitalId: undefined, upazilaId: 'u2' })], NOW, S)).toBeUndefined();
  });

  it('finds nothing in an empty list', () => {
    expect(newestDuplicate(draft, [], NOW, S)).toBeUndefined();
  });
});

describe('mergeBlocker (F-707, V06)', () => {
  const into = open({ id: 'into' });

  it('allows two open alike requests, live or covered, whenever they were posted', () => {
    expect(mergeBlocker(open({ id: 'from', status: 'covered' }), into)).toBeNull();
    expect(mergeBlocker(open({ id: 'from', createdAt: NOW - 10 * 24 * HOUR }), into)).toBeNull();
    expect(mergeBlocker(open({ id: 'from', hospitalId: undefined }), open({ id: 'into', hospitalId: undefined }))).toBe(
      null,
    );
  });

  it('refuses the same request', () => {
    expect(mergeBlocker(open({ id: 'into' }), into)).toBe('same_request');
  });

  it('refuses a closed or hidden request on either side', () => {
    expect(mergeBlocker(open({ id: 'from', status: 'closed' }), into)).toBe('closed');
    expect(mergeBlocker(open({ id: 'from' }), open({ id: 'into', hiddenByModerator: true }))).toBe('closed');
  });

  it('refuses requests that differ in area, group, component or place, and "Not sure"', () => {
    for (const different of [
      { isDemo: true },
      { bloodGroup: 'A+' as const },
      { component: 'platelets' as const },
      { hospitalId: 'h2' },
      { hospitalId: undefined },
    ]) {
      expect(mergeBlocker(open({ id: 'from', ...different }), into)).toBe('different');
    }
    expect(
      mergeBlocker(open({ id: 'from', bloodGroup: 'not_sure' }), open({ id: 'into', bloodGroup: 'not_sure' })),
    ).toBe('different');
  });
});

describe('mergeSuggestions (SCR-V03)', () => {
  const request = open({ id: 'this', createdAt: NOW - 10 * HOUR });

  it('lists mergeable requests within S-31 of this one, either side, newest first, at most the limit', () => {
    const candidates = [
      open({ id: 'before', createdAt: NOW - 30 * HOUR }),
      open({ id: 'after', createdAt: NOW }),
      open({ id: 'tooOld', createdAt: NOW - 34 * HOUR - 1 }),
      open({ id: 'other', bloodGroup: 'O+' }),
      open({ id: 'this', createdAt: NOW - 10 * HOUR }),
    ];
    expect(mergeSuggestions(request, candidates, S, 5).map((c) => c.id)).toEqual(['after', 'before']);
    expect(mergeSuggestions(request, candidates, S, 1).map((c) => c.id)).toEqual(['after']);
    expect(mergeSuggestions(request, [], S, 5)).toEqual([]);
  });
});

describe('planAnswerMerge', () => {
  const a = (id: string, donorProfileId: string, state: Answer['state']): Answer => ({ id, donorProfileId, state });

  it('ranks a confirmed place highest, any "yes" above a "no", and a "no" above an unanswered alert', () => {
    expect(ANSWER_RANK.confirmed).toBeGreaterThan(ANSWER_RANK.standby);
    expect(ANSWER_RANK.standby).toBeGreaterThan(ANSWER_RANK.accepted);
    expect(ANSWER_RANK.accepted).toBeGreaterThan(ANSWER_RANK.declined);
    expect(ANSWER_RANK.declined).toBe(ANSWER_RANK.withdrew);
    expect(ANSWER_RANK.withdrew).toBe(ANSWER_RANK.not_responding);
    expect(ANSWER_RANK.not_responding).toBeGreaterThan(ANSWER_RANK.opened);
    expect(ANSWER_RANK.opened).toBeGreaterThan(ANSWER_RANK.notified);
  });

  it('moves answers from donors only on the other request', () => {
    expect(planAnswerMerge([a('f1', 'd1', 'confirmed'), a('f2', 'd2', 'notified')], [a('i1', 'd3', 'opened')])).toEqual(
      { move: ['f1', 'f2'], remove: [] },
    );
  });

  it('keeps the stronger answer of a donor on both, and the one on this request on a tie', () => {
    const plan = planAnswerMerge(
      [a('f1', 'd1', 'confirmed'), a('f2', 'd2', 'notified'), a('f3', 'd3', 'declined')],
      [a('i1', 'd1', 'standby'), a('i2', 'd2', 'confirmed'), a('i3', 'd3', 'withdrew')],
    );
    expect(plan).toEqual({ move: ['f1'], remove: ['i1', 'f2', 'f3'] });
  });

  it('keeps a "no" on either request over an alert the donor never answered', () => {
    const plan = planAnswerMerge(
      [a('f1', 'd1', 'opened'), a('f2', 'd2', 'declined'), a('f3', 'd3', 'not_responding')],
      [a('i1', 'd1', 'declined'), a('i2', 'd2', 'notified'), a('i3', 'd3', 'accepted')],
    );
    expect(plan).toEqual({ move: ['f2'], remove: ['f1', 'i2', 'f3'] });
  });

  it('does nothing with no answers', () => {
    expect(planAnswerMerge([], [a('i1', 'd1', 'opened')])).toEqual({ move: [], remove: [] });
  });
});

describe('mergedNeeds', () => {
  it('takes the larger number of bags and dengue from either', () => {
    expect(mergedNeeds({ unitsNeeded: 3, isDengue: false }, { unitsNeeded: 2, isDengue: true })).toEqual({
      unitsNeeded: 3,
      isDengue: true,
    });
    expect(mergedNeeds({ unitsNeeded: 1, isDengue: false }, { unitsNeeded: 2, isDengue: false })).toEqual({
      unitsNeeded: 2,
      isDengue: false,
    });
  });
});
