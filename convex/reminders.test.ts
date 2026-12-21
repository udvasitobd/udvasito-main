/**
 * Helpful reminders (F-505, US-D11, Q-084; specs §6.6 daily 03:00 Asia/Dhaka, NTF-11, NTF-12, §6.3
 * `donors.confirmStillAvailable`): who gets "You can donate again from today" and "Still available to donate?", that
 * they wait for the quiet hours, that an answer stops the nudges, the Donate-tab question, and the switch.
 * Quiet hours S-21 are 00:00–07:00 and S-28 is 90 days. Fake timers keep the push component quiet.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { api, internal } from './_generated/api';
import type { Id } from './_generated/dataModel';
import { readAppError } from './_lib/errors';
import { defaultSettings } from './rules/settings';
import { dhakaMidnight } from './rules/time';
import { donor, insertProfile, setupMatching, signIn, type DonorOptions, type MatchPlaces, type T } from './test.setup';

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** 03:00 on Thu 3 Dec 2026 in Dhaka — the daily job. */
const NOW = Date.UTC(2026, 11, 2, 21, 0);
/** 07:00 that morning, when the quiet hours end. */
const MORNING = NOW + 4 * HOUR;
const TODAY = dhakaMidnight('2026-12-03');
/** An answer older than S-28 days. */
const OLD = NOW - 100 * DAY;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});
afterEach(() => {
  vi.useRealTimers();
});

const codeOf = async (promise: Promise<unknown>) => {
  try {
    await promise;
    return null;
  } catch (error) {
    return readAppError(error)?.code ?? `non-app error: ${String(error)}`;
  }
};

const setFeatures = (t: T, on: Partial<ReturnType<typeof defaultSettings>['features']>) =>
  t.run(async (ctx) => {
    const value = { ...defaultSettings().features, ...on };
    const row = await ctx.db
      .query('settings')
      .withIndex('by_key', (q) => q.eq('key', 'features'))
      .unique();
    if (row) await ctx.db.patch(row._id, { value });
    else await ctx.db.insert('settings', { key: 'features', value });
  });

async function advanceTo(t: T, at: number) {
  vi.advanceTimersByTime(Math.max(0, at - Date.now()));
  await t.finishInProgressScheduledFunctions();
}

/** A moment a function saw: the test clock moves on a millisecond or so inside each call. */
const near = (at: number) => expect.closeTo(at, -3);
const isNear = (value: number | undefined, at: number) => value !== undefined && Math.abs(value - at) < 500;

/** The cron entry at `at` (03:00 Dhaka), then its parts and their follow-ups — not the reminders they plan. */
async function runDaily(t: T, at = NOW): Promise<number> {
  await advanceTo(t, at);
  const ranAt = Date.now();
  await t.mutation(internal.reminders.daily, {});
  for (let i = 0; i < 4; i++) await advanceTo(t, Date.now() + 1);
  return ranAt;
}

async function setup(on = true) {
  const { t, where } = await setupMatching();
  if (on) await setFeatures(t, { reminders: true });
  return { t, where };
}

let people = 0;
async function signedInDonor(t: T, where: MatchPlaces, options: DonorOptions = {}) {
  people += 1;
  const { as, userId } = await signIn(t, `remind${people}@example.com`);
  return { as, ...(await donor(t, where, { authUserId: userId, ...options })) };
}

const donorOf = async (t: T, id: Id<'donorProfiles'>) => (await t.run((ctx) => ctx.db.get(id)))!;
const alertsTo = (t: T, recipientId: Id<'profiles'>, template: string) =>
  t.run(async (ctx) =>
    (
      await ctx.db
        .query('notifications')
        .withIndex('by_recipient', (q) => q.eq('recipientId', recipientId))
        .collect()
    ).filter((n) => n.template === template),
  );

describe('reminders while the switch is off', () => {
  it('the daily job plans nothing and marks no one', async () => {
    const { t, where } = await setup(false);
    const eligible = await donor(t, where, { eligibleFrom: TODAY });
    const stale = await donor(t, where, { availabilityConfirmedAt: OLD });
    await runDaily(t);
    await advanceTo(t, MORNING + DAY);
    expect(await alertsTo(t, eligible.profileId, 'NTF-11')).toEqual([]);
    expect(await alertsTo(t, stale.profileId, 'NTF-12')).toEqual([]);
    expect((await donorOf(t, stale.donorProfileId)).availabilityNudgedAt).toBeUndefined();
  });

  it('a reminder already planned does not go once the switch is off', async () => {
    const { t, where } = await setup();
    const eligible = await donor(t, where, { eligibleFrom: TODAY });
    await runDaily(t);
    await setFeatures(t, { reminders: false });
    await advanceTo(t, MORNING);
    expect(await alertsTo(t, eligible.profileId, 'NTF-11')).toEqual([]);
  });
});

describe('NTF-11 “You can donate again from today”', () => {
  it('on the day the rest ends, when the quiet hours end — only live donors who are available', async () => {
    const { t, where } = await setup();
    const today = await donor(t, where, { eligibleFrom: TODAY, profile: { language: 'bn' } });
    const tomorrow = await donor(t, where, { eligibleFrom: dhakaMidnight('2026-12-04') });
    const yesterday = await donor(t, where, { eligibleFrom: dhakaMidnight('2026-12-02') });
    const paused = await donor(t, where, { eligibleFrom: TODAY, availability: 'paused', pausedUntil: NOW + DAY });
    const notAvailable = await donor(t, where, { eligibleFrom: TODAY, availability: 'unavailable' });
    const notLive = await donor(t, where, { eligibleFrom: TODAY, live: false });
    await runDaily(t);

    await advanceTo(t, MORNING - MINUTE);
    expect(await alertsTo(t, today.profileId, 'NTF-11')).toEqual([]);
    await advanceTo(t, MORNING);
    expect(await alertsTo(t, today.profileId, 'NTF-11')).toMatchObject([{ isDemo: false }]);
    for (const other of [tomorrow, yesterday, paused, notAvailable, notLive]) {
      expect(await alertsTo(t, other.profileId, 'NTF-11')).toEqual([]);
    }
  });

  it('waits for the end of the donor’s own quiet hours', async () => {
    const { t, where } = await setup();
    const late = await donor(t, where, { eligibleFrom: TODAY, quietStart: '22:00', quietEnd: '09:00' });
    await runDaily(t);
    await advanceTo(t, MORNING);
    expect(await alertsTo(t, late.profileId, 'NTF-11')).toEqual([]);
    await advanceTo(t, MORNING + 2 * HOUR);
    expect(await alertsTo(t, late.profileId, 'NTF-11')).toHaveLength(1);
  });

  it('does not go when the donor paused in the meantime', async () => {
    const { t, where } = await setup();
    const d = await signedInDonor(t, where, { eligibleFrom: TODAY });
    await runDaily(t);
    await d.as.mutation(api.donors.setAvailability, { availability: 'paused', pausedUntil: '2026-12-10' });
    await advanceTo(t, MORNING);
    expect(await alertsTo(t, d.profileId, 'NTF-11')).toEqual([]);
  });

  it('not when the live rule no longer lets the donor in (the stored flag can lag), planned or going', async () => {
    const { t, where } = await setup();
    const suspended = await donor(t, where, { eligibleFrom: TODAY, profile: { status: 'suspended' } });
    const frozenLater = await donor(t, where, { eligibleFrom: TODAY });
    await runDaily(t);
    await t.run((ctx) => ctx.db.patch(frozenLater.profileId, { status: 'frozen' }));
    await advanceTo(t, MORNING);
    expect(await alertsTo(t, suspended.profileId, 'NTF-11')).toEqual([]);
    expect(await alertsTo(t, frozenLater.profileId, 'NTF-11')).toEqual([]);
  });

  it('a practice donor gets it in the practice area', async () => {
    const { t, where } = await setup();
    const p = await donor(t, where, { eligibleFrom: TODAY, isDemo: true, profile: { isDemo: true } });
    await runDaily(t);
    await advanceTo(t, MORNING);
    expect(await alertsTo(t, p.profileId, 'NTF-11')).toMatchObject([{ isDemo: true }]);
  });
});

describe('NTF-12 “Still available to donate?”', () => {
  it('to live, available donors with no answer for S-28 days, after the quiet hours', async () => {
    const { t, where } = await setup();
    const stale = await donor(t, where, { availabilityConfirmedAt: OLD });
    const fresh = await donor(t, where, { availabilityConfirmedAt: NOW - 10 * DAY });
    const resting = await donor(t, where, { availabilityConfirmedAt: OLD, eligibleFrom: NOW - 10 * DAY });
    const paused = await donor(t, where, {
      availabilityConfirmedAt: OLD,
      availability: 'paused',
      pausedUntil: NOW + DAY,
    });
    const notAvailable = await donor(t, where, { availabilityConfirmedAt: OLD, availability: 'unavailable' });
    const notLive = await donor(t, where, { availabilityConfirmedAt: OLD, live: false });
    const ranAt = await runDaily(t);

    expect((await donorOf(t, stale.donorProfileId)).availabilityNudgedAt).toEqual(near(ranAt));
    await advanceTo(t, MORNING - MINUTE);
    expect(await alertsTo(t, stale.profileId, 'NTF-12')).toEqual([]);
    await advanceTo(t, MORNING);
    expect(await alertsTo(t, stale.profileId, 'NTF-12')).toMatchObject([{ isDemo: false }]);
    for (const other of [fresh, resting, paused, notAvailable, notLive]) {
      expect(await alertsTo(t, other.profileId, 'NTF-12')).toEqual([]);
      expect((await donorOf(t, other.donorProfileId)).availabilityNudgedAt).toBeUndefined();
    }
  });

  it('once per S-28 days while there is no answer', async () => {
    const { t, where } = await setup();
    const stale = await donor(t, where, { availabilityConfirmedAt: OLD });
    await runDaily(t);
    await runDaily(t, NOW + DAY);
    await runDaily(t, NOW + 89 * DAY);
    await advanceTo(t, MORNING + 89 * DAY);
    expect(await alertsTo(t, stale.profileId, 'NTF-12')).toHaveLength(1);

    const ranAt = await runDaily(t, NOW + 90 * DAY);
    await advanceTo(t, MORNING + 90 * DAY);
    expect(await alertsTo(t, stale.profileId, 'NTF-12')).toHaveLength(2);
    expect((await donorOf(t, stale.donorProfileId)).availabilityNudgedAt).toEqual(near(ranAt));
  });

  it('“Yes, still available” before it goes stops it, and the clock starts again', async () => {
    const { t, where } = await setup();
    const d = await signedInDonor(t, where, { availabilityConfirmedAt: OLD });
    expect((await d.as.query(api.donors.getMine, {}))?.askStillAvailable).toBe(true);
    await runDaily(t);
    const answeredAt = Date.now();
    await d.as.mutation(api.donors.confirmStillAvailable, {});
    await advanceTo(t, MORNING);
    expect(await alertsTo(t, d.profileId, 'NTF-12')).toEqual([]);
    expect(await donorOf(t, d.donorProfileId)).toMatchObject({ availabilityConfirmedAt: near(answeredAt) });
    expect((await donorOf(t, d.donorProfileId)).availabilityNudgedAt).toBeUndefined();
    expect((await d.as.query(api.donors.getMine, {}))?.askStillAvailable).toBe(false);

    await runDaily(t, NOW + 89 * DAY);
    expect((await donorOf(t, d.donorProfileId)).availabilityNudgedAt).toBeUndefined();
    await runDaily(t, NOW + 90 * DAY);
    await advanceTo(t, MORNING + 90 * DAY);
    expect(await alertsTo(t, d.profileId, 'NTF-12')).toHaveLength(1);
  });

  it('changing availability is an answer too', async () => {
    const { t, where } = await setup();
    const d = await signedInDonor(t, where, { availabilityConfirmedAt: OLD });
    await runDaily(t);
    await advanceTo(t, MORNING);
    await d.as.mutation(api.donors.setAvailability, { availability: 'unavailable' });
    await d.as.mutation(api.donors.setAvailability, { availability: 'available' });
    expect((await donorOf(t, d.donorProfileId)).availabilityNudgedAt).toBeUndefined();
    expect((await d.as.query(api.donors.getMine, {}))?.askStillAvailable).toBe(false);
  });

  it('the day a pause ends counts as an answer', async () => {
    const { t, where } = await setup();
    const d = await donor(t, where, { availabilityConfirmedAt: OLD, availability: 'paused', pausedUntil: NOW - HOUR });
    const endedAt = Date.now();
    await t.mutation(internal.donors.endPauses, {});
    expect(await donorOf(t, d.donorProfileId)).toMatchObject({
      availability: 'available',
      availabilityConfirmedAt: near(endedAt),
    });
    await runDaily(t, NOW + DAY);
    await advanceTo(t, MORNING + DAY);
    expect(await alertsTo(t, d.profileId, 'NTF-12')).toEqual([]);
  });

  it('not when the live rule no longer lets the donor in: not asked, not marked, not sent', async () => {
    const { t, where } = await setup();
    const oldConsent = await donor(t, where, { availabilityConfirmedAt: OLD, healthConsentVersion: '2026-01-01-old' });
    const suspendedLater = await donor(t, where, { availabilityConfirmedAt: OLD });
    await runDaily(t);
    expect((await donorOf(t, oldConsent.donorProfileId)).availabilityNudgedAt).toBeUndefined();
    await t.run((ctx) => ctx.db.patch(suspendedLater.profileId, { status: 'suspended' }));
    await advanceTo(t, MORNING);
    expect(await alertsTo(t, oldConsent.profileId, 'NTF-12')).toEqual([]);
    expect(await alertsTo(t, suspendedLater.profileId, 'NTF-12')).toEqual([]);
  });

  it('a practice donor gets it in the practice area', async () => {
    const { t, where } = await setup();
    const p = await donor(t, where, { availabilityConfirmedAt: OLD, isDemo: true, profile: { isDemo: true } });
    await runDaily(t);
    await advanceTo(t, MORNING);
    expect(await alertsTo(t, p.profileId, 'NTF-12')).toMatchObject([{ isDemo: true }]);
  });

  it('more donors than one batch: every one is asked', async () => {
    const { t, where } = await setup();
    const ids: Id<'donorProfiles'>[] = [];
    for (let i = 0; i < 101; i++) ids.push((await donor(t, where, { availabilityConfirmedAt: OLD })).donorProfileId);
    const ranAt = await runDaily(t);
    const nudged = await t.run(async (ctx) =>
      (await Promise.all(ids.map((id) => ctx.db.get(id)))).filter((d) => isNear(d?.availabilityNudgedAt, ranAt)),
    );
    expect(nudged).toHaveLength(101);
  });
});

describe('donors.confirmStillAvailable and the Donate-tab question', () => {
  it('only the donor themselves; not while the switch is off', async () => {
    const { t, where } = await setup(false);
    expect(await codeOf(t.mutation(api.donors.confirmStillAvailable, {}))).toBe('ERR_UNAUTHENTICATED');
    const { as, userId } = await signIn(t, 'remind-member@example.com');
    await insertProfile(t, userId, {});
    expect(await codeOf(as.mutation(api.donors.confirmStillAvailable, {}))).toBe('ERR_FORBIDDEN');

    const d = await signedInDonor(t, where, { availabilityConfirmedAt: OLD });
    expect(await codeOf(d.as.mutation(api.donors.confirmStillAvailable, {}))).toBe('ERR_NOT_FOUND');
    expect((await d.as.query(api.donors.getMine, {}))?.askStillAvailable).toBe(false);
    expect((await donorOf(t, d.donorProfileId)).availabilityConfirmedAt).toBe(OLD);
  });

  it('asks only a live, available donor whose last answer is S-28 days old', async () => {
    const { t, where } = await setup();
    const ask = async (options: DonorOptions) => {
      const d = await signedInDonor(t, where, options);
      return (await d.as.query(api.donors.getMine, {}))?.askStillAvailable;
    };
    expect(await ask({ availabilityConfirmedAt: OLD })).toBe(true);
    expect(await ask({ availabilityConfirmedAt: NOW - 10 * DAY })).toBe(false);
    expect(await ask({ availabilityConfirmedAt: OLD, eligibleFrom: NOW + 30 * DAY })).toBe(false);
    expect(await ask({ availabilityConfirmedAt: OLD, availability: 'unavailable' })).toBe(false);
    expect(await ask({ availabilityConfirmedAt: OLD, live: false })).toBe(false);
    expect(await ask({ availabilityConfirmedAt: OLD, healthConsentVersion: '2026-01-01-old' })).toBe(false);
  });
});
