import { describe, expect, it } from 'vitest';

import { clockText, spokenClockText } from './countdown';

describe('clockText', () => {
  it('shows minutes and seconds, rounded up to the whole second', () => {
    expect(clockText(245_000)).toBe('4:05');
    expect(clockText(244_001)).toBe('4:05');
    expect(clockText(30 * 60_000)).toBe('30:00');
    expect(clockText(999)).toBe('0:01');
  });

  it('never below 0:00', () => {
    expect(clockText(0)).toBe('0:00');
    expect(clockText(-5_000)).toBe('0:00');
  });
});

describe('spokenClockText', () => {
  it('changes once a minute', () => {
    expect(spokenClockText(240_000)).toBe('4:00');
    expect(spokenClockText(181_000)).toBe('4:00');
    expect(spokenClockText(180_000)).toBe('3:00');
    expect(spokenClockText(1)).toBe('1:00');
    expect(spokenClockText(0)).toBe('0:00');
    expect(spokenClockText(-1)).toBe('0:00');
  });
});
