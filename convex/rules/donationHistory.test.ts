import { describe, expect, it } from 'vitest';

import {
  DONATION_MILESTONES,
  DONATION_STATES,
  donatedGroup,
  donationDay,
  donationMilestones,
  historyPlace,
  isDonation,
  newestFirst,
} from './donationHistory';

describe('donationMilestones (PRD F-506)', () => {
  it('the badges are the 1st, 5th, 10th and 25th donation', () => {
    expect(DONATION_MILESTONES).toEqual([1, 5, 10, 25]);
  });

  it('none earned yet: each says how many are still to go', () => {
    expect(donationMilestones(0)).toEqual([
      { count: 1, earned: false, left: 1 },
      { count: 5, earned: false, left: 5 },
      { count: 10, earned: false, left: 10 },
      { count: 25, earned: false, left: 25 },
    ]);
  });

  it('a badge is earned on the donation that reaches it, and stays earned', () => {
    expect(donationMilestones(1).map((m) => m.earned)).toEqual([true, false, false, false]);
    expect(donationMilestones(5)).toEqual([
      { count: 1, earned: true, left: 0 },
      { count: 5, earned: true, left: 0 },
      { count: 10, earned: false, left: 5 },
      { count: 25, earned: false, left: 20 },
    ]);
    expect(donationMilestones(30).every((m) => m.earned && m.left === 0)).toBe(true);
  });
});

describe('isDonation', () => {
  it('a donation is held by a confirmed answer, also one later marked not responding or withdrawn', () => {
    expect(DONATION_STATES).toEqual(['confirmed', 'not_responding', 'withdrew']);
  });

  it('only "Yes, I donated" is a donation', () => {
    expect(isDonation('donated')).toBe(true);
    expect(isDonation('did_not_donate')).toBe(false);
    expect(isDonation('not_yet')).toBe(false);
    expect(isDonation(undefined)).toBe(false);
  });
});

describe('donationDay', () => {
  it('the day the donor chose; else the Dhaka day of the answer', () => {
    const answeredAt = Date.UTC(2026, 10, 30, 19, 0); // 1 Dec, 01:00 in Dhaka
    expect(donationDay('2026-11-29', answeredAt)).toBe('2026-11-29');
    expect(donationDay(undefined, answeredAt)).toBe('2026-12-01');
  });
});

describe('donatedGroup', () => {
  it('the donor’s own group, whatever the request asked for', () => {
    expect(donatedGroup('O-', 'O+')).toBe('O-');
    expect(donatedGroup('AB+', 'any')).toBe('AB+');
  });

  it('a donor who does not know their group: the request’s when it named one, else none', () => {
    expect(donatedGroup('unknown', 'B+')).toBe('B+');
    expect(donatedGroup('unknown', 'any')).toBeNull();
    expect(donatedGroup('unknown', 'not_sure')).toBeNull();
  });
});

describe('historyPlace', () => {
  const names = { place: 'typed or hospital', area: 'thana' };

  it('the place as donors saw it', () => {
    expect(historyPlace(names, { hiddenByModerator: false })).toBe('typed or hospital');
    expect(historyPlace(names, { hiddenByModerator: false, hospitalId: 'h1' })).toBe('typed or hospital');
  });

  it('a request a moderator hid: its listed hospital, else the thana — never the typed place', () => {
    expect(historyPlace(names, { hiddenByModerator: true, hospitalId: 'h1' })).toBe('typed or hospital');
    expect(historyPlace(names, { hiddenByModerator: true })).toBe('thana');
  });
});

describe('newestFirst', () => {
  it('the later day first; on the same day the later answer first; the input is left as it was', () => {
    const rows = [
      { id: 'a', date: '2026-08-01', answeredAt: 5 },
      { id: 'b', date: '2026-11-20', answeredAt: 1 },
      { id: 'c', date: '2026-11-20', answeredAt: 3 },
      { id: 'd', date: '2025-12-31', answeredAt: 9 },
    ];
    expect(newestFirst(rows).map((r) => r.id)).toEqual(['c', 'b', 'a', 'd']);
    expect(rows.map((r) => r.id)).toEqual(['a', 'b', 'c', 'd']);
  });
});
