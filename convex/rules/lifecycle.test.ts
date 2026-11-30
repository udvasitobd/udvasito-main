import { describe, expect, it } from 'vitest';

import { autoCloseAt, canReopen, reopenUntil } from './lifecycle';
import { defaultSettings } from './settings';

const S = defaultSettings();
const HOUR = 60 * 60 * 1000;
/** 27 Nov 2026, 10:00 in Dhaka. */
const NOW = Date.UTC(2026, 10, 27, 4, 0);

describe('autoCloseAt (S-17)', () => {
  it('S-17 hours after needed-by', () => {
    expect(autoCloseAt(NOW, S)).toBe(NOW + 6 * HOUR);
    expect(autoCloseAt(NOW, { autoCloseAfterNeededHours: 1 })).toBe(NOW + HOUR);
  });
});

describe('reopenUntil / canReopen (S-34, Q-032)', () => {
  const closed = (overrides: Partial<Parameters<typeof reopenUntil>[0]> = {}) => ({
    status: 'closed',
    closeReason: 'fulfilled',
    closedAt: NOW,
    neededBy: NOW + 2 * 24 * HOUR,
    ...overrides,
  });

  it('S-34 after the family closed it', () => {
    expect(reopenUntil(closed(), S)).toBe(NOW + 24 * HOUR);
    expect(reopenUntil(closed({ hiddenByModerator: true }), S)).toBeNull(); // hidden by a moderator
    expect(reopenUntil(closed({ closeReason: 'not_needed' }), S)).toBe(NOW + 24 * HOUR);
    expect(canReopen(closed(), NOW + 24 * HOUR - 1, S)).toBe(true);
    expect(canReopen(closed(), NOW + 24 * HOUR, S)).toBe(false);
  });

  it('never once needed-by has passed', () => {
    expect(reopenUntil(closed({ neededBy: NOW + 3 * HOUR }), S)).toBe(NOW + 3 * HOUR);
    expect(canReopen(closed({ neededBy: NOW + 3 * HOUR }), NOW + 3 * HOUR, S)).toBe(false);
    expect(canReopen(closed({ neededBy: NOW - HOUR }), NOW, S)).toBe(false);
  });

  it('not after an auto-close or a removal, not while open, and not with S-34 = 0', () => {
    for (const closeReason of ['expired', 'removed', 'merged']) {
      expect(reopenUntil(closed({ closeReason }), S)).toBeNull();
    }
    expect(reopenUntil(closed({ status: 'live' }), S)).toBeNull();
    expect(reopenUntil({ status: 'closed', neededBy: NOW + HOUR }, S)).toBeNull();
    expect(reopenUntil({ status: 'closed', closedAt: NOW, neededBy: NOW + HOUR }, S)).toBeNull();
    expect(canReopen(closed({ status: 'covered' }), NOW, S)).toBe(false);
    expect(canReopen(closed(), NOW, { reopenWindowHours: 0 })).toBe(false);
  });
});
