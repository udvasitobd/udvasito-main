import { describe, expect, it } from 'vitest';

import { coversArea, pickHotline } from './duty';

describe('coversArea', () => {
  const area = { upazilaId: 'kotwali', districtId: 'chattogram' };

  it('covers a ticked thana', () => {
    expect(coversArea({ upazilaIds: ['kotwali'], districtIds: [] }, area)).toBe(true);
  });

  it('covers every thana of a whole district', () => {
    expect(coversArea({ upazilaIds: [], districtIds: ['chattogram'] }, area)).toBe(true);
  });

  it('does not cover another thana or district', () => {
    expect(coversArea({ upazilaIds: ['panchlaish'], districtIds: ['coxs_bazar'] }, area)).toBe(false);
    expect(coversArea({ upazilaIds: [], districtIds: [] }, area)).toBe(false);
  });
});

describe('pickHotline', () => {
  const v = (id: string, lastShownAt: number | null, activeClaims = 0) => ({ id, lastShownAt, activeClaims });
  const ids = (list: { id: string }[]) => list.map((c) => c.id);

  it('shows the volunteer shown longest ago first, never-shown before all', () => {
    expect(ids(pickHotline([v('a', 300), v('b', null), v('c', 100)], 3))).toEqual(['b', 'c', 'a']);
  });

  it('then the one with the fewest open cases', () => {
    expect(ids(pickHotline([v('a', null, 2), v('b', null, 0), v('c', 50, 0)], 2))).toEqual(['b', 'a']);
  });

  it('keeps the given order for equals and takes at most max', () => {
    expect(ids(pickHotline([v('a', null), v('b', null), v('c', null)], 2))).toEqual(['a', 'b']);
    expect(pickHotline([v('a', null)], 0)).toEqual([]);
    expect(pickHotline([v('a', null)], -1)).toEqual([]);
    expect(pickHotline([], 2)).toEqual([]);
  });

  it('does not change the list it was given', () => {
    const list = [v('a', 9), v('b', 1)];
    pickHotline(list, 2);
    expect(ids(list)).toEqual(['a', 'b']);
  });
});
