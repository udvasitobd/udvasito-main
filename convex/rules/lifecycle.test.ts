import { describe, expect, it } from 'vitest';

import { autoCloseAt, canReopen, canRepeat, reopenUntil } from './lifecycle';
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

describe('canRepeat (F-210, Q-082)', () => {
  const closed = (overrides: Partial<Parameters<typeof canRepeat>[0]> = {}) => ({
    status: 'closed',
    closeReason: 'expired',
    heldByVolunteer: false,
    ...overrides,
  });

  it('any closed request the family posted, however it closed', () => {
    for (const closeReason of ['fulfilled', 'not_needed', 'expired', 'merged'])
      expect(canRepeat(closed({ closeReason }))).toBe(true);
    expect(canRepeat(closed({ closeReason: undefined }))).toBe(true);
    expect(canRepeat(closed({ hiddenByModerator: false }))).toBe(true);
  });

  it('never an open request, one a moderator removed or hid, nor a volunteer’s post not taken over', () => {
    expect(canRepeat(closed({ status: 'live' }))).toBe(false);
    expect(canRepeat(closed({ status: 'covered' }))).toBe(false);
    expect(canRepeat(closed({ closeReason: 'removed' }))).toBe(false);
    expect(canRepeat(closed({ hiddenByModerator: true }))).toBe(false);
    expect(canRepeat(closed({ heldByVolunteer: true }))).toBe(false);
  });
});
