import { describe, expect, it } from 'vitest';

import { pauseEndsAt, pauseOver, pauseUntilDate } from './availability';

const QUIET = { quietHours: { start: '00:00', end: '07:00' } };
const HOUR = 60 * 60 * 1000;

describe('pausing requests (F-602, VAL-20, Q-034)', () => {
  it('"1 week" and "1 month" run until a calendar date', () => {
    expect(pauseUntilDate('week', '2026-11-28')).toBe('2026-12-05');
    expect(pauseUntilDate('month', '2026-11-28')).toBe('2026-12-28');
    expect(pauseUntilDate('month', '2027-01-31')).toBe('2027-02-28');
  });

  it('ends on the morning of that date, when the quiet hours end', () => {
    expect(pauseEndsAt('2026-12-05', QUIET)).toBe(Date.UTC(2026, 11, 5, 1, 0)); // 07:00 in Dhaka
    expect(pauseEndsAt('2026-12-05', { quietHours: { start: '23:00', end: '06:00' } })).toBe(
      Date.UTC(2026, 11, 5, 0, 0),
    );
    // Quiet hours that do not cover midnight: the pause ends at 00:00.
    expect(pauseEndsAt('2026-12-05', { quietHours: { start: '13:00', end: '14:00' } })).toBe(
      Date.UTC(2026, 11, 4, 18, 0),
    );
  });

  it('is over once its end has come (or when it has no end)', () => {
    const end = pauseEndsAt('2026-12-05', QUIET);
    expect(pauseOver({ availability: 'paused', pausedUntil: end }, end - 1)).toBe(false);
    expect(pauseOver({ availability: 'paused', pausedUntil: end }, end)).toBe(true);
    expect(pauseOver({ availability: 'paused' }, end)).toBe(true);
    expect(pauseOver({ availability: 'available', pausedUntil: end - HOUR }, end)).toBe(false);
    expect(pauseOver({ availability: 'unavailable' }, end)).toBe(false);
  });
});
