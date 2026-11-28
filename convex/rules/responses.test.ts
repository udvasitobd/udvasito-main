import { describe, expect, it } from 'vitest';

import {
  canAnswer,
  contactExpiry,
  firstInLine,
  laterDonation,
  replacementFor,
  slotFor,
  stillComingBeforeNeeded,
  stillComingOpen,
  stillComingTimes,
  unitsCovered,
  whyNotEligible,
  withNoShow,
  type AcceptingDonor,
} from './responses';
import { defaultSettings } from './settings';

const S = defaultSettings();
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** 27 Nov 2026, 10:00 in Dhaka. */
const NOW = Date.UTC(2026, 10, 27, 4, 0);

const donor = (overrides: Partial<AcceptingDonor> = {}): AcceptingDonor => ({
  live: true,
  bloodGroup: 'B+',
  plateletOptIn: false,
  gender: 'male',
  neverDonated: true,
  dateOfBirth: '1999-04-12',
  ...overrides,
});
const B_POS = { bloodGroup: 'B+' as const, component: 'whole_blood' as const };

describe('who may answer', () => {
  it('only a donor who has not answered yet', () => {
    expect(canAnswer('notified')).toBe(true);
    expect(canAnswer('opened')).toBe(true);
    for (const state of ['accepted', 'confirmed', 'standby', 'declined', 'withdrew', 'not_responding'] as const) {
      expect(canAnswer(state)).toBe(false);
    }
  });
});

describe('whyNotEligible (ERR_NOT_ELIGIBLE reasons, specs §6.7)', () => {
  it('a live donor of the right group, old enough and rested, may accept', () => {
    expect(whyNotEligible(donor(), B_POS, NOW, S)).toBeNull();
    expect(whyNotEligible(donor({ bloodGroup: 'O-' }), { ...B_POS, bloodGroup: 'any' }, NOW, S)).toBeNull();
  });

  it('not live, wrong or unknown group, platelets without opt-in', () => {
    expect(whyNotEligible(donor({ live: false }), B_POS, NOW, S)).toEqual({ reason: 'notLive' });
    expect(whyNotEligible(donor({ bloodGroup: 'O-' }), B_POS, NOW, S)).toEqual({ reason: 'group' });
    expect(whyNotEligible(donor({ bloodGroup: 'unknown' }), B_POS, NOW, S)).toEqual({ reason: 'group' });
    expect(whyNotEligible(donor(), { ...B_POS, bloodGroup: 'not_sure' }, NOW, S)).toEqual({ reason: 'group' });
    expect(whyNotEligible(donor(), { ...B_POS, component: 'platelets' }, NOW, S)).toEqual({ reason: 'platelets' });
    expect(whyNotEligible(donor({ plateletOptIn: true }), { ...B_POS, component: 'platelets' }, NOW, S)).toBeNull();
  });

  it('age limits and the donation interval', () => {
    expect(whyNotEligible(donor({ dateOfBirth: '2009-01-01' }), B_POS, NOW, S)).toEqual({
      reason: 'age',
      min: S.minAge,
      max: S.maxDonorAge,
    });
    expect(whyNotEligible(donor({ dateOfBirth: '1950-01-01' }), B_POS, NOW, S)?.reason).toBe('age');
    const recent = donor({ neverDonated: false, lastDonationDate: '2026-11-01', lastDonationType: 'whole_blood' });
    const result = whyNotEligible(recent, B_POS, NOW, S);
    expect(result?.reason).toBe('cooldown');
    expect(result && 'date' in result ? result.date : 0).toBeGreaterThan(NOW);
  });
});

describe('slots', () => {
  it('the first units + S-12 donors are confirmed, the rest wait on standby', () => {
    const settings = { extraConfirmedSlots: 1 };
    expect([0, 1, 2, 3].map((n) => slotFor(n, 1, settings))).toEqual(['confirmed', 'confirmed', 'standby', 'standby']);
    expect(slotFor(2, 2, settings)).toBe('confirmed');
    expect(slotFor(0, 1, { extraConfirmedSlots: 0 })).toBe('confirmed');
    expect(slotFor(1, 1, { extraConfirmedSlots: 0 })).toBe('standby');
  });

  it('units covered never count the extra slot', () => {
    expect(unitsCovered(2, 1)).toBe(1);
    expect(unitsCovered(1, 2)).toBe(1);
  });
});

describe('contactExpiry (S-17, S-18)', () => {
  it('S-18 days after close; an open request counts from its auto-close time', () => {
    const closedAt = NOW + HOUR;
    expect(contactExpiry({ neededBy: NOW, closedAt }, NOW, S)).toBe(closedAt + S.contactVisibleAfterCloseDays * DAY);
    expect(contactExpiry({ neededBy: NOW + 2 * HOUR }, NOW, S)).toBe(
      NOW + 2 * HOUR + S.autoCloseAfterNeededHours * HOUR + S.contactVisibleAfterCloseDays * DAY,
    );
    // Needed-by already passed: counted from now.
    expect(contactExpiry({ neededBy: NOW - DAY }, NOW, S)).toBe(
      NOW + S.autoCloseAfterNeededHours * HOUR + S.contactVisibleAfterCloseDays * DAY,
    );
  });
});

describe('laterDonation', () => {
  it('keeps the later date', () => {
    expect(laterDonation(undefined, '2026-11-20')).toBe('2026-11-20');
    expect(laterDonation('2026-11-25', '2026-11-20')).toBe('2026-11-25');
    expect(laterDonation('2026-10-01', '2026-11-20')).toBe('2026-11-20');
  });
});

describe('stillComingTimes (S-15, S-15c, S-16)', () => {
  const at = (confirmedAt: number, neededBy: number, urgency: 'now' | 'today' | 'later') =>
    stillComingTimes(confirmedAt, { neededBy, urgency }, S);

  it('S-15 after the confirmation (10 min for "Now", 20 min otherwise) and S-15c (30 min) before needed-by', () => {
    expect(at(NOW, NOW + 2 * HOUR, 'now')).toEqual([NOW + 10 * MINUTE, NOW + 90 * MINUTE]);
    expect(at(NOW, NOW + 6 * HOUR, 'today')).toEqual([NOW + 20 * MINUTE, NOW + 330 * MINUTE]);
    expect(at(NOW, NOW + 2 * DAY, 'later')).toEqual([NOW + 20 * MINUTE, NOW + 2 * DAY - 30 * MINUTE]);
  });

  it('earliest first; never at or before the confirmation', () => {
    // Confirmed 36 min before needed-by: the S-15c check (6 min) comes first; the S-15 one (10 min) is inside its window.
    expect(at(NOW, NOW + 36 * MINUTE, 'now')).toEqual([NOW + 6 * MINUTE]);
    // Confirmed 20 min before needed-by: S-15c is already past.
    expect(at(NOW, NOW + 20 * MINUTE, 'now')).toEqual([NOW + 10 * MINUTE]);
    expect(at(NOW, NOW - HOUR, 'now')).toEqual([NOW + 10 * MINUTE]);
    expect(at(NOW, NOW + 30 * MINUTE, 'now')).toEqual([NOW + 10 * MINUTE]);
  });

  it('a second check exactly one answer window after the first is kept', () => {
    // S-15 at +10 min, S-15c at +15 min: 5 min apart = S-16.
    expect(at(NOW, NOW + 45 * MINUTE, 'now')).toEqual([NOW + 10 * MINUTE, NOW + 15 * MINUTE]);
    expect(at(NOW, NOW + 44 * MINUTE, 'now')).toEqual([NOW + 10 * MINUTE]);
  });
});

describe('stillComingBeforeNeeded (S-15c)', () => {
  it('S-15c before needed-by', () => {
    expect(stillComingBeforeNeeded(NOW + 2 * HOUR, S)).toBe(NOW + 90 * MINUTE);
    expect(stillComingBeforeNeeded(NOW, { stillComingBeforeNeededMin: 45 })).toBe(NOW - 45 * MINUTE);
  });
});

describe('stillComingOpen', () => {
  it('asked and not answered since that question', () => {
    expect(stillComingOpen({})).toBe(false);
    expect(stillComingOpen({ stillComingAskedAt: NOW })).toBe(true);
    expect(stillComingOpen({ stillComingAskedAt: NOW, stillComingAnsweredAt: NOW + MINUTE })).toBe(false);
    expect(stillComingOpen({ stillComingAskedAt: NOW + HOUR, stillComingAnsweredAt: NOW })).toBe(true);
  });
});

describe('firstInLine', () => {
  it('the earliest "yes" moves up first, then the earliest alert', () => {
    const late = { id: 'late', acceptedAt: NOW + 2 * MINUTE, notifiedAt: NOW - HOUR };
    const early = { id: 'early', acceptedAt: NOW + MINUTE, notifiedAt: NOW };
    const twin = { id: 'twin', acceptedAt: NOW + MINUTE, notifiedAt: NOW - MINUTE };
    const never = { id: 'never', notifiedAt: NOW - 2 * HOUR };
    expect(firstInLine([late, early, never, twin])?.id).toBe('twin');
    expect(firstInLine([never, late])?.id).toBe('late');
    expect(firstInLine([])).toBeUndefined();
  });
});

describe('replacementFor (PRD §5.5–§5.6, Q-031)', () => {
  type Req = Parameters<typeof replacementFor>[0];
  const request = (overrides: Partial<Req> = {}): Req => ({ status: 'live', wave: 1, bloodGroup: 'B+', ...overrides });

  it('a standby donor moves up first, live or covered', () => {
    expect(replacementFor(request(), true, false, S)).toEqual({ kind: 'promote' });
    expect(replacementFor(request({ status: 'covered' }), true, false, S)).toEqual({ kind: 'promote' });
    expect(replacementFor(request({ status: 'closed' }), true, false, S)).toEqual({ kind: 'none' });
  });

  it('no standby: the next wave now while searching, then the escalation after the last wave', () => {
    expect(replacementFor(request(), false, false, S)).toEqual({ kind: 'wave', wave: 2 });
    expect(replacementFor(request({ wave: 2 }), false, false, S)).toEqual({ kind: 'wave', wave: 3 });
    expect(replacementFor(request({ wave: 3 }), false, false, S)).toEqual({ kind: 'escalate' });
    expect(replacementFor(request({ bloodGroup: 'not_sure', wave: 0 }), false, false, S)).toEqual({
      kind: 'escalate',
    });
  });

  it('still covered (the extra slot took it): nothing, unless silence asks for a backup wave', () => {
    expect(replacementFor(request({ status: 'covered' }), false, false, S)).toEqual({ kind: 'none' });
    expect(replacementFor(request({ status: 'covered' }), false, true, S)).toEqual({ kind: 'wave', wave: 2 });
    expect(replacementFor(request({ status: 'covered', wave: 3 }), false, true, S)).toEqual({ kind: 'none' });
    expect(replacementFor(request({ status: 'closed' }), false, true, S)).toEqual({ kind: 'none' });
  });
});

describe('withNoShow (S-37)', () => {
  it('adds now and keeps only the S-37 window', () => {
    expect(withNoShow([NOW - 91 * DAY, NOW - 10 * DAY, NOW + DAY], NOW, S)).toEqual([NOW - 10 * DAY, NOW]);
    expect(withNoShow([], NOW, S)).toEqual([NOW]);
  });
});
