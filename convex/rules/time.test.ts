import { describe, expect, it } from 'vitest';

import {
  addDays,
  addMonths,
  afterQuietHours,
  DAY_MS,
  dhakaDate,
  dhakaDayStart,
  dhakaMidnight,
  dhakaMidnightAfter,
  dhakaMonthStart,
  inQuietHours,
  isClockTime,
} from './time';

describe('isClockTime (S-21’s format; a donor’s own quiet hours — Q-087)', () => {
  it('is "HH:mm" from 00:00 to 23:59', () => {
    for (const ok of ['00:00', '07:00', '22:30', '23:59']) expect(isClockTime(ok), ok).toBe(true);
    for (const bad of ['', '7:00', '24:00', '12:60', '12:5', '12:00:00', ' 12:00', 'ab:cd']) {
      expect(isClockTime(bad), bad).toBe(false);
    }
  });
});

describe('Dhaka calendar time (UTC+6, no daylight saving)', () => {
  it('dhakaDate uses Dhaka, not UTC', () => {
    // 2026-11-27 18:30 UTC is 00:30 on the 28th in Dhaka.
    expect(dhakaDate(Date.UTC(2026, 10, 27, 18, 30))).toBe('2026-11-28');
    expect(dhakaDate(Date.UTC(2026, 10, 27, 17, 59))).toBe('2026-11-27');
  });

  it('dhakaMidnight is 18:00 UTC the day before', () => {
    expect(dhakaMidnight('2026-11-28')).toBe(Date.UTC(2026, 10, 27, 18, 0));
    expect(dhakaMidnightAfter('2026-11-28', 2)).toBe(dhakaMidnight('2026-11-28') + 2 * DAY_MS);
  });

  it('dhakaDayStart finds 00:00 of the same Dhaka day', () => {
    const lateEvening = Date.UTC(2026, 10, 28, 17, 59); // 23:59 on the 28th in Dhaka
    expect(dhakaDayStart(lateEvening)).toBe(dhakaMidnight('2026-11-28'));
    expect(dhakaDayStart(dhakaMidnight('2026-11-29'))).toBe(dhakaMidnight('2026-11-29'));
  });

  it('dhakaMonthStart finds 00:00 on the 1st in Dhaka', () => {
    expect(dhakaMonthStart(Date.UTC(2026, 10, 30, 18, 30))).toBe(dhakaMidnight('2026-12-01'));
    expect(dhakaMonthStart(Date.UTC(2026, 10, 15))).toBe(dhakaMidnight('2026-11-01'));
  });
});

describe('inQuietHours (S-21, Dhaka time)', () => {
  const at = (hh: number, mm = 0) => Date.UTC(2026, 10, 27, hh - 6, mm); // hh:mm in Dhaka on 27 Nov 2026

  it('a window inside one day: start inside, end outside', () => {
    expect(inQuietHours(at(0), '00:00', '07:00')).toBe(true);
    expect(inQuietHours(at(6, 59), '00:00', '07:00')).toBe(true);
    expect(inQuietHours(at(7), '00:00', '07:00')).toBe(false);
    expect(inQuietHours(at(23, 59), '00:00', '07:00')).toBe(false);
  });

  it('a window across midnight', () => {
    expect(inQuietHours(at(22, 30), '22:00', '07:00')).toBe(true);
    expect(inQuietHours(at(3), '22:00', '07:00')).toBe(true);
    expect(inQuietHours(at(12), '22:00', '07:00')).toBe(false);
  });

  it('start = end means no quiet hours', () => {
    expect(inQuietHours(at(3), '00:00', '00:00')).toBe(false);
  });
});

describe('afterQuietHours (S-21, Dhaka time)', () => {
  const at = (day: number, hh: number, mm = 0) => Date.UTC(2026, 10, day, hh - 6, mm); // hh:mm in Dhaka on `day` Nov

  it('outside the quiet hours: unchanged', () => {
    expect(afterQuietHours(at(27, 7), '00:00', '07:00')).toBe(at(27, 7));
    expect(afterQuietHours(at(27, 21), '22:00', '07:00')).toBe(at(27, 21));
    expect(afterQuietHours(at(27, 3), '00:00', '00:00')).toBe(at(27, 3));
  });

  it('inside: the end of them, the same night or the next morning', () => {
    expect(afterQuietHours(at(27, 0), '00:00', '07:00')).toBe(at(27, 7));
    expect(afterQuietHours(at(27, 6, 59), '00:00', '07:00')).toBe(at(27, 7));
    expect(afterQuietHours(at(27, 3), '22:00', '07:00')).toBe(at(27, 7));
    expect(afterQuietHours(at(27, 23), '22:00', '07:00')).toBe(at(28, 7));
  });
});

describe('calendar date arithmetic', () => {
  it('adds days across months, years and leap days', () => {
    expect(addDays('2026-11-28', 7)).toBe('2026-12-05');
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('adds months, keeping the day or taking the last day of a shorter month', () => {
    expect(addMonths('2026-11-28', 1)).toBe('2026-12-28');
    expect(addMonths('2026-12-15', 1)).toBe('2027-01-15');
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28');
    expect(addMonths('2028-01-31', 1)).toBe('2028-02-29');
    expect(addMonths('2026-08-31', 1)).toBe('2026-09-30');
  });
});
