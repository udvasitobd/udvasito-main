import { describe, expect, it } from 'vitest';

import {
  barHeight,
  coverageState,
  gapHours,
  hourRanges,
  roundMinutes,
  roundSeconds,
  sparkPoints,
  waitingCount,
} from './dashboardMath';

describe('dashboard helpers', () => {
  it('counts requests waiting more than 15 minutes', () => {
    const now = 100 * 60_000;
    expect(waitingCount([now - 16 * 60_000, now - 15 * 60_000, now - 60_000], now)).toBe(1);
    expect(waitingCount([], now)).toBe(0);
  });

  it('names each coverage hour and lists the gaps', () => {
    const hours = [
      { hour: 0, sampledDays: 7, coveredDays: 7 },
      { hour: 1, sampledDays: 7, coveredDays: 3 },
      { hour: 2, sampledDays: 2, coveredDays: 0 },
      { hour: 3, sampledDays: 0, coveredDays: 0 },
    ];
    expect(hours.map(coverageState)).toEqual(['full', 'some', 'none', 'noData']);
    expect(gapHours(hours)).toEqual([1, 2]);
  });

  it('writes hours as ranges', () => {
    expect(hourRanges([14, 2, 3, 4, 5, 3])).toBe('02–05, 14');
    expect(hourRanges([0, 23])).toBe('00, 23');
    expect(hourRanges([])).toBe('');
  });

  it('bar heights keep small values visible', () => {
    expect(barHeight(0, 10, 100)).toBe(0);
    expect(barHeight(5, 0, 100)).toBe(0);
    expect(barHeight(1, 1000, 100)).toBe(2);
    expect(barHeight(5, 10, 100)).toBe(50);
  });

  it('spark line points run from left to right, 0 at the bottom', () => {
    expect(sparkPoints([0, 2, 1], 100, 24)).toBe('0,22 50,2 100,12');
    expect(sparkPoints([3], 100, 24)).toBe('0,2');
    expect(sparkPoints([], 100, 24)).toBe('');
    expect(sparkPoints([0, 0], 0, 24)).toBe('');
    expect(sparkPoints([0, 0], 10, 24)).toBe('0,22 10,22');
  });

  it('rounds the medians for reading', () => {
    expect(roundSeconds(40.5)).toBe(41);
    expect(roundMinutes(2.25)).toBe(2.3);
    expect(roundMinutes(12.5)).toBe(13);
  });
});
