/** The AI quota day (schema `aiQuota.day`): the calendar date in America/Los_Angeles, when the free tier resets. */
import { describe, expect, it } from 'vitest';

import { pacificDate } from './aiQuota';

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
