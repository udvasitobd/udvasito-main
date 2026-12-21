import { describe, expect, it } from 'vitest';

import { compareBoard, foldText, minutesWaiting, onBoard, type BoardFilters, type BoardRow } from './board';

const row = (fields: Partial<BoardRow> = {}): BoardRow => ({
  status: 'live',
  urgency: 'today',
  bloodGroup: 'B+',
  component: 'whole_blood',
  waitingFrom: 1000,
  neededBy: 10_000,
  claim: 'none',
  names: ['Chattogram Medical College Hospital', 'চট্টগ্রাম মেডিকেল কলেজ হাসপাতাল', 'Panchlaish', 'পাঁচলাইশ'],
  ...fields,
});
const all: BoardFilters = { group: null, component: null, claim: 'all', text: '' };

describe('foldText', () => {
  it('ignores case, outer spaces and repeated spaces', () => {
    expect(foldText('  Chattogram   MEDICAL ')).toBe('chattogram medical');
    expect(foldText('')).toBe('');
  });
});

describe('onBoard', () => {
  it('keeps everything with no filter', () => {
    expect(onBoard(row(), all)).toBe(true);
  });

  it('filters by group and component', () => {
    expect(onBoard(row(), { ...all, group: 'B+' })).toBe(true);
    expect(onBoard(row(), { ...all, group: 'O-' })).toBe(false);
    expect(onBoard(row({ bloodGroup: 'not_sure' }), { ...all, group: 'not_sure' })).toBe(true);
    expect(onBoard(row(), { ...all, component: 'whole_blood' })).toBe(true);
    expect(onBoard(row(), { ...all, component: 'platelets' })).toBe(false);
  });

  it('filters by claim: unclaimed, mine, all', () => {
    const claims = ['none', 'mine', 'other'] as const;
    const kept = (claim: BoardFilters['claim']) => claims.filter((c) => onBoard(row({ claim: c }), { ...all, claim }));
    expect(kept('unclaimed')).toEqual(['none']);
    expect(kept('mine')).toEqual(['mine']);
    expect(kept('all')).toEqual(['none', 'mine', 'other']);
  });

  it('finds the hospital or area in either language', () => {
    expect(onBoard(row(), { ...all, text: '  medical  college ' })).toBe(true);
    expect(onBoard(row(), { ...all, text: 'পাঁচলাইশ' })).toBe(true);
    expect(onBoard(row(), { ...all, text: 'Halishahar' })).toBe(false);
  });
});

describe('compareBoard', () => {
  const order = (rows: Record<string, BoardRow>) =>
    Object.entries(rows)
      .sort(([, a], [, b]) => compareBoard(a, b))
      .map(([name]) => name);

  it('searching before covered, then "now" first', () => {
    expect(
      order({
        covered: row({ status: 'covered', urgency: 'now', waitingFrom: null }),
        today: row({ urgency: 'today' }),
        now: row({ urgency: 'now', waitingFrom: 5000 }),
      }),
    ).toEqual(['now', 'today', 'covered']);
  });

  it('then those with no confirmed donor, longest waiting first, then the earliest needed-by', () => {
    expect(
      order({
        partly: row({ waitingFrom: null, neededBy: 1 }),
        recent: row({ waitingFrom: 9000 }),
        longest: row({ waitingFrom: 100 }),
        sameLater: row({ waitingFrom: 9000, neededBy: 20_000 }),
      }),
    ).toEqual(['longest', 'recent', 'sameLater', 'partly']);
  });
});

describe('minutesWaiting', () => {
  it('counts whole minutes and never goes below 0', () => {
    expect(minutesWaiting(0, 59_999)).toBe(0);
    expect(minutesWaiting(0, 12 * 60_000 + 5)).toBe(12);
    expect(minutesWaiting(10_000, 0)).toBe(0);
  });
});
