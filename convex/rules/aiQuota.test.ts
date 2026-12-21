/** The AI quota day (schema `aiQuota.day`): the calendar date in America/Los_Angeles, when the free tier resets. */
import { describe, expect, it } from 'vitest';

import { aiQuotaState, pacificDate, pacificDayBounds } from './aiQuota';

const HOUR = 60 * 60 * 1000;

describe('pacificDate', () => {
  it('winter is UTC−8: the day turns at 08:00 UTC', () => {
    expect(pacificDate(Date.UTC(2026, 10, 29, 7, 59))).toBe('2026-11-28');
    expect(pacificDate(Date.UTC(2026, 10, 29, 8, 0))).toBe('2026-11-29');
    expect(pacificDate(Date.UTC(2027, 0, 1, 7, 59))).toBe('2026-12-31');
  });

  it('summer is UTC−7: the day turns at 07:00 UTC', () => {
    expect(pacificDate(Date.UTC(2026, 6, 1, 6, 59))).toBe('2026-06-30');
    expect(pacificDate(Date.UTC(2026, 6, 1, 7, 0))).toBe('2026-07-01');
  });

  it('summer time starts on the second Sunday of March and ends on the first Sunday of November', () => {
    // 2026: 8 March and 1 November. Midnight before each change still has the old offset.
    expect(pacificDate(Date.UTC(2026, 2, 8, 7, 30))).toBe('2026-03-07');
    expect(pacificDate(Date.UTC(2026, 2, 9, 7, 30))).toBe('2026-03-09');
    expect(pacificDate(Date.UTC(2026, 10, 1, 7, 30))).toBe('2026-11-01');
    expect(pacificDate(Date.UTC(2026, 10, 2, 7, 30))).toBe('2026-11-01');
    // 2027: 14 March (the month starts on a Monday) and 7 November.
    expect(pacificDate(Date.UTC(2027, 2, 14, 7, 30))).toBe('2027-03-13');
    expect(pacificDate(Date.UTC(2027, 10, 7, 7, 30))).toBe('2027-11-07');
  });

  it('matches the time-zone database every hour, 2026–2030', () => {
    const format = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' });
    const wrong: string[] = [];
    for (let t = Date.UTC(2026, 0, 1); t < Date.UTC(2031, 0, 1); t += HOUR) {
      if (pacificDate(t) !== format.format(t)) wrong.push(new Date(t).toISOString());
    }
    expect(wrong).toEqual([]);
  });
});

describe('pacificDayBounds', () => {
  it('winter: from 08:00 UTC to the next 08:00 UTC', () => {
    expect(pacificDayBounds(Date.UTC(2026, 10, 29, 12))).toEqual({
      start: Date.UTC(2026, 10, 29, 8),
      end: Date.UTC(2026, 10, 30, 8),
    });
    expect(pacificDayBounds(Date.UTC(2026, 10, 29, 7, 59))).toEqual({
      start: Date.UTC(2026, 10, 28, 8),
      end: Date.UTC(2026, 10, 29, 8),
    });
  });

  it('summer, across a month end, and the 23- and 25-hour days', () => {
    expect(pacificDayBounds(Date.UTC(2026, 5, 30, 20))).toEqual({
      start: Date.UTC(2026, 5, 30, 7),
      end: Date.UTC(2026, 6, 1, 7),
    });
    // 8 March 2026 has 23 hours; 1 November 2026 has 25.
    expect(pacificDayBounds(Date.UTC(2026, 2, 8, 12))).toEqual({
      start: Date.UTC(2026, 2, 8, 8),
      end: Date.UTC(2026, 2, 9, 7),
    });
    expect(pacificDayBounds(Date.UTC(2026, 10, 1, 12))).toEqual({
      start: Date.UTC(2026, 10, 1, 7),
      end: Date.UTC(2026, 10, 2, 8),
    });
  });

  it('every hour of 2026–2030 lies inside its own day', () => {
    const wrong: string[] = [];
    for (let t = Date.UTC(2026, 0, 1); t < Date.UTC(2031, 0, 1); t += HOUR) {
      const { start, end } = pacificDayBounds(t);
      const ok = start <= t && t < end && pacificDate(start) === pacificDate(t) && pacificDate(end) !== pacificDate(t);
      if (!ok || pacificDate(start - 1) === pacificDate(t)) wrong.push(new Date(t).toISOString());
    }
    expect(wrong).toEqual([]);
  });
});

describe('aiQuotaState (PRD §6.3)', () => {
  it('under the cut-off, from it, at the limit', () => {
    expect(aiQuotaState(0, 500, 80)).toBe('under');
    expect(aiQuotaState(399, 500, 80)).toBe('under');
    expect(aiQuotaState(400, 500, 80)).toBe('over');
    expect(aiQuotaState(499, 500, 80)).toBe('over');
    expect(aiQuotaState(500, 500, 80)).toBe('full');
    expect(aiQuotaState(0, 0, 80)).toBe('full');
  });
});
