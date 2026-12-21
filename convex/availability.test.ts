/**
 * Pausing requests (specs SCR-D01, VAL-20, §6.3 `donors.setAvailability`, §6.6 hourly cron; PRD F-602; story D05;
 * Q-034): a pause until a date, the hourly job that ends it with NTF-13, and that a paused donor is never alerted.
 * Quiet hours S-21 are 00:00–07:00, so a pause until 5 Dec ends at 07:00 on 5 Dec (Dhaka).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { api, internal } from './_generated/api';
import type { Id } from './_generated/dataModel';
import { readAppError } from './_lib/errors';
import { donor, postRequest, setupMatching, signIn, type MatchPlaces, type T } from './test.setup';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
/** 07:00 on 5 Dec 2026 in Dhaka. */
const FIVE_DEC_MORNING = Date.UTC(2026, 11, 5, 1, 0);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(Date.UTC(2026, 10, 28, 4, 0)); // Sat 28 Nov, 10:00 in Dhaka
});
afterEach(() => {
  vi.useRealTimers();
});

async function codeOf(promise: Promise<unknown>): Promise<string | null> {
  try {
    await promise;
    return null;
  } catch (error) {
    return readAppError(error)?.code ?? `non-app error: ${String(error)}`;
  }
}

let people = 0;
async function signedInDonor(t: T, where: MatchPlaces, options: Parameters<typeof donor>[2] = {}) {
  people += 1;
  const { as, userId } = await signIn(t, `pause${people}@example.com`);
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
const availabilityEvents = (t: T) =>
  t.run(async (ctx) =>
    (await ctx.db.query('events').collect())
      .filter((e) => e.name === 'availability_changed')
      .map((e) => ({ actorRole: e.actorRole, props: e.props })),
  );

describe('donors.setAvailability — paused (VAL-20)', () => {
  it('pauses until the morning of the chosen date; another date moves it; the same one changes nothing', async () => {
    const { t, where } = await setupMatching();
    const d = await signedInDonor(t, where);
    await d.as.mutation(api.donors.setAvailability, { availability: 'paused', pausedUntil: '2026-12-05' });
    expect(await donorOf(t, d.donorProfileId)).toMatchObject({
      availability: 'paused',
      pausedUntil: FIVE_DEC_MORNING,
    });
    expect((await d.as.query(api.donors.getMine, {}))?.donor).toMatchObject({
      availability: 'paused',
      pausedUntil: FIVE_DEC_MORNING,
    });

    await d.as.mutation(api.donors.setAvailability, { availability: 'paused', pausedUntil: '2026-12-05' });
    await d.as.mutation(api.donors.setAvailability, { availability: 'paused', pausedUntil: '2026-12-28' });
    expect((await donorOf(t, d.donorProfileId)).pausedUntil).toBe(Date.UTC(2026, 11, 28, 1, 0));
    await d.as.mutation(api.donors.setAvailability, { availability: 'available' });
    expect((await donorOf(t, d.donorProfileId)).pausedUntil).toBeUndefined();
    expect(await availabilityEvents(t)).toEqual([
      { actorRole: 'member', props: { state: 'paused' } },
      { actorRole: 'member', props: { state: 'paused' } },
      { actorRole: 'member', props: { state: 'available' } },
    ]);
  });

  it('refuses a date outside tomorrow … 180 days, or none', async () => {
    const { t, where } = await setupMatching();
    const d = await signedInDonor(t, where);
    for (const pausedUntil of ['2026-11-28', '2027-05-28', 'soon', undefined]) {
      expect(
        await codeOf(d.as.mutation(api.donors.setAvailability, { availability: 'paused', pausedUntil })),
        String(pausedUntil),
      ).toBe('ERR_VALIDATION');
    }
    await d.as.mutation(api.donors.setAvailability, { availability: 'paused', pausedUntil: '2027-05-27' });
    expect((await donorOf(t, d.donorProfileId)).availability).toBe('paused');
  });

  it('needs a signed-in donor', async () => {
    const { t } = await setupMatching();
    const args = { availability: 'paused' as const, pausedUntil: '2026-12-05' };
    expect(await codeOf(t.mutation(api.donors.setAvailability, args))).toBe('ERR_UNAUTHENTICATED');
    const { as } = await signIn(t, 'not-a-donor@example.com');
    expect(await codeOf(as.mutation(api.donors.setAvailability, args))).not.toBeNull();
  });
});

describe('internal.donors.endPauses (hourly cron)', () => {
  it('ends due pauses with NTF-13 in the donor’s language; later pauses wait', async () => {
    const { t, where } = await setupMatching();
    const a = await signedInDonor(t, where, { profile: { language: 'bn' } });
    const b = await signedInDonor(t, where);
    await a.as.mutation(api.donors.setAvailability, { availability: 'paused', pausedUntil: '2026-12-05' });
    await b.as.mutation(api.donors.setAvailability, { availability: 'paused', pausedUntil: '2026-12-06' });

    vi.setSystemTime(FIVE_DEC_MORNING - 1);
    await t.mutation(internal.donors.endPauses, {});
    expect((await donorOf(t, a.donorProfileId)).availability).toBe('paused');

    vi.setSystemTime(FIVE_DEC_MORNING + HOUR / 2);
    await t.mutation(internal.donors.endPauses, {});
    expect(await donorOf(t, a.donorProfileId)).toMatchObject({ availability: 'available' });
    expect((await donorOf(t, a.donorProfileId)).pausedUntil).toBeUndefined();
    expect((await donorOf(t, b.donorProfileId)).availability).toBe('paused');
    const [ended] = await alertsTo(t, a.profileId, 'NTF-13');
    expect(ended).toMatchObject({ template: 'NTF-13', isDemo: false });
    expect(await alertsTo(t, b.profileId, 'NTF-13')).toEqual([]);
    expect((await availabilityEvents(t)).at(-1)).toEqual({ actorRole: 'system', props: { state: 'available' } });

    // Running again changes nothing for a; b's turn comes the next morning.
    await t.mutation(internal.donors.endPauses, {});
    expect(await alertsTo(t, a.profileId, 'NTF-13')).toHaveLength(1);
    vi.setSystemTime(FIVE_DEC_MORNING + DAY);
    await t.mutation(internal.donors.endPauses, {});
    expect((await donorOf(t, b.donorProfileId)).availability).toBe('available');
  });

  it('practice donors are resumed in the practice area', async () => {
    const { t, where } = await setupMatching();
    const p = await signedInDonor(t, where, { isDemo: true, profile: { isDemo: true } });
    await p.as.mutation(api.donors.setAvailability, { availability: 'paused', pausedUntil: '2026-12-05' });
    vi.setSystemTime(FIVE_DEC_MORNING);
    await t.mutation(internal.donors.endPauses, {});
    expect(await alertsTo(t, p.profileId, 'NTF-13')).toMatchObject([{ isDemo: true }]);
  });
});

describe('matching skips paused donors', () => {
  it('a paused donor gets no alert; once the pause ends they are alerted again', async () => {
    const { t, where } = await setupMatching();
    const d = await signedInDonor(t, where);
    await d.as.mutation(api.donors.setAvailability, { availability: 'paused', pausedUntil: '2026-12-05' });
    await postRequest(t, where, { unitsNeeded: 1 });
    await t.finishAllScheduledFunctions(() => vi.runAllTimers());
    expect(await alertsTo(t, d.profileId, 'NTF-01')).toEqual([]);

    vi.setSystemTime(FIVE_DEC_MORNING);
    await t.mutation(internal.donors.endPauses, {});
    await postRequest(t, where, { unitsNeeded: 1 });
    await t.finishInProgressScheduledFunctions();
    vi.advanceTimersByTime(1000);
    await t.finishInProgressScheduledFunctions();
    expect(await alertsTo(t, d.profileId, 'NTF-01')).toHaveLength(1);
  });
});
