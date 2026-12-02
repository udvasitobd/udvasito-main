import { describe, expect, it } from 'vitest';

import {
  askStillAvailable,
  eligibleAgainStillDue,
  eligibleAgainToday,
  reminderSendAt,
  staleBefore,
  stillAvailableNudgeDue,
  type ReminderDonor,
} from './reminders';
import { dhakaMidnight } from './time';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
/** 03:00 on Thu 3 Dec 2026 in Dhaka — the daily job. */
const NOW = Date.UTC(2026, 11, 2, 21, 0);
const QUIET = { start: '00:00', end: '07:00' };

const donor = (over: Partial<ReminderDonor> = {}): ReminderDonor => ({
  live: true,
  availability: 'available',
  availabilityConfirmedAt: NOW - 10 * DAY,
  eligibleFrom: 0,
  ...over,
});

describe('eligibleAgainToday (NTF-11)', () => {
  it('the day the rest ends, from its first minute to its last', () => {
    expect(eligibleAgainToday(donor({ eligibleFrom: dhakaMidnight('2026-12-03') }), NOW)).toBe(true);
    expect(eligibleAgainToday(donor({ eligibleFrom: dhakaMidnight('2026-12-03') }), NOW + 20 * HOUR)).toBe(true);
    expect(eligibleAgainToday(donor({ eligibleFrom: dhakaMidnight('2026-12-03') }), NOW + 21 * HOUR)).toBe(false);
  });

  it('not the day before or after, and never for someone who has not donated', () => {
    expect(eligibleAgainToday(donor({ eligibleFrom: dhakaMidnight('2026-12-02') }), NOW)).toBe(false);
    expect(eligibleAgainToday(donor({ eligibleFrom: dhakaMidnight('2026-12-04') }), NOW)).toBe(false);
    expect(eligibleAgainToday(donor({ eligibleFrom: 0 }), NOW)).toBe(false);
  });

  it('only a live donor who is available', () => {
    const today = dhakaMidnight('2026-12-03');
    expect(eligibleAgainToday(donor({ eligibleFrom: today, live: false }), NOW)).toBe(false);
    expect(eligibleAgainToday(donor({ eligibleFrom: today, availability: 'paused' }), NOW)).toBe(false);
    expect(eligibleAgainToday(donor({ eligibleFrom: today, availability: 'unavailable' }), NOW)).toBe(false);
  });
});

describe('eligibleAgainStillDue (NTF-11 when it goes)', () => {
  const day = dhakaMidnight('2026-12-03');

  it('still live, available and the same day of rest', () => {
    expect(eligibleAgainStillDue(donor({ eligibleFrom: day }), day)).toBe(true);
  });

  it('not after a new donation, a pause or “Not available”, or when no longer live', () => {
    expect(eligibleAgainStillDue(donor({ eligibleFrom: dhakaMidnight('2027-04-02') }), day)).toBe(false);
    expect(eligibleAgainStillDue(donor({ eligibleFrom: day, availability: 'paused' }), day)).toBe(false);
    expect(eligibleAgainStillDue(donor({ eligibleFrom: day, availability: 'unavailable' }), day)).toBe(false);
    expect(eligibleAgainStillDue(donor({ eligibleFrom: day, live: false }), day)).toBe(false);
  });
});

describe('staleBefore', () => {
  it('the midnight after the day S-28 days ago (Dhaka)', () => {
    expect(staleBefore(NOW, 90)).toBe(dhakaMidnight('2026-09-05'));
    expect(staleBefore(NOW, 30)).toBe(dhakaMidnight('2026-11-04'));
  });
});

describe('askStillAvailable (the Donate tab question)', () => {
  it('asks once S-28 whole days have passed since the last answer, whatever its hour', () => {
    const lateOnDay0 = dhakaMidnight('2026-09-04') + 23 * HOUR;
    expect(askStillAvailable(donor({ availabilityConfirmedAt: lateOnDay0 }), NOW, 90)).toBe(true);
    const earlyOnDay1 = dhakaMidnight('2026-09-05');
    expect(askStillAvailable(donor({ availabilityConfirmedAt: earlyOnDay1 }), NOW, 90)).toBe(false);
    expect(askStillAvailable(donor({ availabilityConfirmedAt: earlyOnDay1 }), NOW + DAY, 90)).toBe(true);
  });

  it('the days of rest after a donation do not count', () => {
    const old = NOW - 200 * DAY;
    expect(askStillAvailable(donor({ availabilityConfirmedAt: old, eligibleFrom: NOW + DAY }), NOW, 90)).toBe(false);
    const eligible89DaysAgo = dhakaMidnight('2026-09-05');
    expect(askStillAvailable(donor({ availabilityConfirmedAt: old, eligibleFrom: eligible89DaysAgo }), NOW, 90)).toBe(
      false,
    );
    const eligible90DaysAgo = dhakaMidnight('2026-09-04');
    expect(askStillAvailable(donor({ availabilityConfirmedAt: old, eligibleFrom: eligible90DaysAgo }), NOW, 90)).toBe(
      true,
    );
  });

  it('never a donor who is not live, paused or not available', () => {
    const old = NOW - 200 * DAY;
    expect(askStillAvailable(donor({ availabilityConfirmedAt: old, live: false }), NOW, 90)).toBe(false);
    expect(askStillAvailable(donor({ availabilityConfirmedAt: old, availability: 'paused' }), NOW, 90)).toBe(false);
    expect(askStillAvailable(donor({ availabilityConfirmedAt: old, availability: 'unavailable' }), NOW, 90)).toBe(
      false,
    );
  });
});

describe('stillAvailableNudgeDue (NTF-12)', () => {
  const old = NOW - 200 * DAY;

  it('the first nudge when the question is due', () => {
    expect(stillAvailableNudgeDue(donor({ availabilityConfirmedAt: old }), NOW, 90)).toBe(true);
    expect(stillAvailableNudgeDue(donor({ availabilityConfirmedAt: NOW - 10 * DAY }), NOW, 90)).toBe(false);
  });

  it('then again every S-28 days while there is no answer', () => {
    const nudged = donor({ availabilityConfirmedAt: old, availabilityNudgedAt: NOW });
    expect(stillAvailableNudgeDue(nudged, NOW + DAY, 90)).toBe(false);
    expect(stillAvailableNudgeDue(nudged, NOW + 89 * DAY, 90)).toBe(false);
    expect(stillAvailableNudgeDue(nudged, NOW + 90 * DAY, 90)).toBe(true);
  });

  it('an answer after the nudge stops it until that answer is S-28 days old', () => {
    const answered = donor({ availabilityConfirmedAt: NOW + 30 * DAY, availabilityNudgedAt: NOW });
    expect(stillAvailableNudgeDue(answered, NOW + 90 * DAY, 90)).toBe(false);
    expect(stillAvailableNudgeDue(answered, NOW + 120 * DAY, 90)).toBe(true);
  });
});

describe('reminderSendAt', () => {
  it('waits for the end of the quiet hours (S-21)', () => {
    expect(reminderSendAt(NOW, QUIET, { quietStart: '00:00', quietEnd: '07:00' })).toBe(NOW + 4 * HOUR);
  });

  it('and for the end of the donor’s own quiet hours', () => {
    expect(reminderSendAt(NOW, QUIET, { quietStart: '22:00', quietEnd: '09:00' })).toBe(NOW + 6 * HOUR);
  });

  it('a donor without quiet hours still gets it after the quiet hours', () => {
    expect(reminderSendAt(NOW, QUIET, { quietStart: '00:00', quietEnd: '00:00' })).toBe(NOW + 4 * HOUR);
  });

  it('never when the donor’s own quiet hours end inside the quiet hours (S-21)', () => {
    const quiet = { start: '04:00', end: '07:00' };
    expect(reminderSendAt(NOW, quiet, { quietStart: '22:00', quietEnd: '05:00' })).toBe(NOW + 4 * HOUR);
  });

  it('when the two together cover the whole day: the end of the quiet hours (S-21)', () => {
    expect(reminderSendAt(NOW, QUIET, { quietStart: '06:00', quietEnd: '01:00' })).toBe(NOW + 4 * HOUR);
  });

  it('outside any quiet hours: at once', () => {
    const noon = NOW + 9 * HOUR;
    expect(reminderSendAt(noon, QUIET, { quietStart: '00:00', quietEnd: '07:00' })).toBe(noon);
  });
});
