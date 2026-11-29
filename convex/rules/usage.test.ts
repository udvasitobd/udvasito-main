import { describe, expect, it } from 'vitest';

import { dhakaMonth, documentBytes, usagePct, usageStatus } from './usage';

describe('usagePct', () => {
  it('a whole-number share of the limit', () => {
    expect(usagePct(0, 1000)).toBe(0);
    expect(usagePct(699, 1000)).toBe(69);
    expect(usagePct(700, 1000)).toBe(70);
    expect(usagePct(1500, 1000)).toBe(150);
    expect(usagePct(-5, 1000)).toBe(0);
  });
  it('no limit counts as used up', () => {
    expect(usagePct(0, 0)).toBe(100);
    expect(usagePct(3, -1)).toBe(100);
  });
});

describe('usageStatus (S-30)', () => {
  it('OK below the warning share, warning from it, critical from the critical share', () => {
    expect(usageStatus(0, 1000, 70, 90)).toBe('ok');
    expect(usageStatus(699, 1000, 70, 90)).toBe('ok');
    expect(usageStatus(700, 1000, 70, 90)).toBe('warn');
    expect(usageStatus(899, 1000, 70, 90)).toBe('warn');
    expect(usageStatus(900, 1000, 70, 90)).toBe('critical');
    expect(usageStatus(5000, 1000, 70, 90)).toBe('critical');
  });
  it('exact at the edge without rounding', () => {
    expect(usageStatus(14, 20, 70, 90)).toBe('warn');
    expect(usageStatus(13, 20, 70, 90)).toBe('ok');
    expect(usageStatus(349_999_999, 500_000_000, 70, 90)).toBe('ok');
    expect(usageStatus(350_000_000, 500_000_000, 70, 90)).toBe('warn');
  });
  it('follows changed settings; no limit is critical', () => {
    expect(usageStatus(750, 1000, 80, 95)).toBe('ok');
    expect(usageStatus(950, 1000, 80, 95)).toBe('critical');
    expect(usageStatus(0, 0, 70, 90)).toBe('critical');
  });
});

describe('dhakaMonth', () => {
  it('the month in Asia/Dhaka (UTC+6)', () => {
    expect(dhakaMonth(Date.UTC(2026, 10, 30, 17, 59))).toBe('2026-11');
    expect(dhakaMonth(Date.UTC(2026, 10, 30, 18, 0))).toBe('2026-12');
    expect(dhakaMonth(Date.UTC(2026, 11, 31, 18, 0))).toBe('2027-01');
  });
});

describe('documentBytes', () => {
  it('JSON in UTF-8', () => {
    expect(documentBytes({ a: 1 })).toBe(7);
    expect(documentBytes('রক্ত')).toBe(2 + 4 * 3);
    expect(documentBytes('é')).toBe(4);
    expect(documentBytes('🩸')).toBe(6);
    expect(documentBytes(undefined)).toBe(0);
  });
});
