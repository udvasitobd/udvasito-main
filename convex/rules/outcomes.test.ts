import { describe, expect, it } from 'vitest';

import {
  asksAboutDonation,
  canChangeOutcome,
  confirmPromptAt,
  confirmReminderAt,
  donationDateFits,
  hasOutcomeToGive,
  isFinal,
  silentNoShow,
} from './outcomes';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const T0 = Date.UTC(2026, 10, 27, 4, 0);
const QUIET = { start: '00:00', end: '07:00' };
const settings = {
  confirmPromptHours: 24,
  confirmReminderHours: 24,
  contactVisibleAfterCloseDays: 7,
  quietHours: QUIET,
};

describe('isFinal', () => {
  it('"Yes, donated" and "No" settle it; "Not yet" and no answer do not', () => {
    expect(isFinal('donated')).toBe(true);
    expect(isFinal('did_not_donate')).toBe(true);
    expect(isFinal('not_yet')).toBe(false);
    expect(isFinal(undefined)).toBe(false);
  });
});

describe('hasOutcomeToGive', () => {
  it('only a donor who held a confirmed place', () => {
    expect(hasOutcomeToGive('confirmed')).toBe(true);
    expect(hasOutcomeToGive('not_responding')).toBe(true);
    for (const state of ['notified', 'opened', 'accepted', 'standby', 'declined', 'withdrew'] as const)
      expect(hasOutcomeToGive(state), state).toBe(false);
  });
});

describe('confirmPromptAt (S-19)', () => {
  const neededBy = T0 + 2 * HOUR;
  it('closed before needed-by: S-19 after the close', () => {
    expect(confirmPromptAt({ neededBy, closedAt: T0 + HOUR }, T0 + 5 * 60 * 1000, settings)).toBe(
      T0 + HOUR + 24 * HOUR,
    );
  });
  it('closed after needed-by (auto-close): S-19 after needed-by', () => {
    expect(confirmPromptAt({ neededBy, closedAt: neededBy + 6 * HOUR }, T0, settings)).toBe(neededBy + 24 * HOUR);
  });
  it('still open: S-19 after needed-by', () => {
    expect(confirmPromptAt({ neededBy }, T0, settings)).toBe(neededBy + 24 * HOUR);
  });
  it('the first contact came after the end: S-19 after the first contact', () => {
    expect(confirmPromptAt({ neededBy, closedAt: neededBy + 6 * HOUR }, neededBy + 3 * HOUR, settings)).toBe(
      neededBy + 27 * HOUR,
    );
  });
});

describe('confirmReminderAt (S-19b)', () => {
  it('S-19b after the prompt', () => {
    expect(confirmReminderAt(T0, settings)).toBe(T0 + 24 * HOUR);
    expect(confirmReminderAt(T0, { confirmReminderHours: 6, quietHours: QUIET })).toBe(T0 + 6 * HOUR);
  });
  it('never inside the quiet hours (S-21): moved to their end', () => {
    // T0 is 10:00 in Dhaka; +16 h is 02:00 the next night → 07:00.
    expect(confirmReminderAt(T0, { confirmReminderHours: 16, quietHours: QUIET })).toBe(T0 + 21 * HOUR);
  });
});

describe('confirmPromptAt — quiet hours (S-21)', () => {
  it('a prompt due at night waits for the morning', () => {
    const neededBy = T0 + 15 * HOUR; // 01:00 in Dhaka
    expect(confirmPromptAt({ neededBy }, T0, settings)).toBe(T0 + 45 * HOUR); // 07:00 the day after next
  });
});

describe('asksAboutDonation', () => {
  it('not after an admin removed the request or it was merged', () => {
    for (const reason of ['fulfilled', 'not_needed', 'expired', undefined])
      expect(asksAboutDonation(reason)).toBe(true);
    expect(asksAboutDonation('removed')).toBe(false);
    expect(asksAboutDonation('merged')).toBe(false);
  });
});

describe('canChangeOutcome', () => {
  it('no answer or "Not yet" can always be changed', () => {
    expect(canChangeOutcome(undefined, undefined, T0, settings)).toBe(true);
    expect(canChangeOutcome('not_yet', T0 - 30 * DAY, T0, settings)).toBe(true);
  });
  it('a final answer for S-18 days', () => {
    expect(canChangeOutcome('donated', T0, T0 + 7 * DAY - 1, settings)).toBe(true);
    expect(canChangeOutcome('donated', T0, T0 + 7 * DAY, settings)).toBe(false);
    expect(canChangeOutcome('did_not_donate', T0, T0 + 8 * DAY, settings)).toBe(false);
    expect(canChangeOutcome('donated', undefined, T0, settings)).toBe(true);
  });
});

describe('donationDateFits', () => {
  it('from the day of the confirmation up to today', () => {
    expect(donationDateFits('2026-11-27', '2026-11-27', '2026-11-28')).toBe(true);
    expect(donationDateFits('2026-11-28', '2026-11-27', '2026-11-28')).toBe(true);
    expect(donationDateFits('2026-11-26', '2026-11-27', '2026-11-28')).toBe(false);
    expect(donationDateFits('2026-11-29', '2026-11-27', '2026-11-28')).toBe(false);
  });
});

describe('silentNoShow', () => {
  const asked = { state: 'confirmed' as const, stillComingAskedAt: T0 };
  it('confirmed, the last "Still coming?" unanswered, no donation of their own', () => {
    expect(silentNoShow(asked)).toBe(true);
    expect(silentNoShow({ ...asked, stillComingAnsweredAt: T0 - 1 })).toBe(true);
    expect(silentNoShow({ ...asked, outcomeDonor: 'not_yet' })).toBe(true);
  });
  it('not when answered, never asked, said they donated, or no longer confirmed', () => {
    expect(silentNoShow({ ...asked, stillComingAnsweredAt: T0 + 1 })).toBe(false);
    expect(silentNoShow({ state: 'confirmed' })).toBe(false);
    expect(silentNoShow({ ...asked, outcomeDonor: 'donated' })).toBe(false);
    expect(silentNoShow({ ...asked, state: 'not_responding' })).toBe(false);
    expect(silentNoShow({ ...asked, state: 'withdrew' })).toBe(false);
  });
});
