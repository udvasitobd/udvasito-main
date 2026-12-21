/**
 * Alert & privacy settings (SCR-D05, F-308, F-404, US-D09, US-D16, Q-087; specs §6.3 `donors.updateSettings`): each
 * choice saves at once and only the fields sent change. Platelets, "I'll call them", "Volunteers may call me directly"
 * and "Hide my donor profile" always; the daily cap, quiet hours and the urgent override with `features.alertLimits`;
 * "Only verified requests" also needs `features.slips` — and counts for matching and donor search only while slip
 * checks can verify a request.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { api, internal } from './_generated/api';
import type { Id } from './_generated/dataModel';
import { readAppError } from './_lib/errors';
import { defaultSettings } from './rules/settings';
import {
  approvedVolunteer,
  donor,
  insertProfile,
  makeT,
  postRequest,
  setupMatching,
  signIn,
  type DonorOptions,
  type MatchPlaces,
  type T,
} from './test.setup';

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(Date.UTC(2026, 10, 27, 4, 0)); // 10:00 in Dhaka
});
afterEach(() => {
  vi.useRealTimers();
});

const errorOf = async (promise: Promise<unknown>) => {
  try {
    await promise;
    return null;
  } catch (error) {
    return readAppError(error) ?? { code: `non-app error: ${String(error)}` };
  }
};
const codeOf = async (promise: Promise<unknown>) => (await errorOf(promise))?.code ?? null;

type Features = ReturnType<typeof defaultSettings>['features'];
const setFeatures = (t: T, on: Partial<Features>) =>
  t.run(async (ctx) => {
    const value = { ...defaultSettings().features, ...on };
    const row = await ctx.db
      .query('settings')
      .withIndex('by_key', (q) => q.eq('key', 'features'))
      .unique();
    if (row) await ctx.db.patch(row._id, { value });
    else await ctx.db.insert('settings', { key: 'features', value });
  });

let people = 0;
/** A signed-in live donor (B+, Kotwali). */
async function signedInDonor(t: T, where: MatchPlaces, options: DonorOptions = {}) {
  people += 1;
  const { as, userId } = await signIn(t, `settings${people}@example.com`);
  const made = await donor(t, where, { ...options, authUserId: userId });
  return { as, ...made };
}

const donorOf = (t: T, donorProfileId: Id<'donorProfiles'>) => t.run((ctx) => ctx.db.get(donorProfileId));

describe('donors.updateSettings', () => {
  it('needs a session and a donor profile; a frozen or suspended account cannot change it', async () => {
    const { t, where } = await setupMatching();
    expect(await codeOf(t.mutation(api.donors.updateSettings, { plateletOptIn: true }))).toBe('ERR_UNAUTHENTICATED');
    const { as, userId } = await signIn(t, 'no-donor@example.com');
    expect(await codeOf(as.mutation(api.donors.updateSettings, { plateletOptIn: true }))).toBe('ERR_CONSENT_REQUIRED');
    await insertProfile(t, userId);
    expect(await codeOf(as.mutation(api.donors.updateSettings, { plateletOptIn: true }))).toBe('ERR_FORBIDDEN');

    const frozen = await signedInDonor(t, where, { profile: { status: 'frozen' } });
    expect(await codeOf(frozen.as.mutation(api.donors.updateSettings, { plateletOptIn: true }))).toBe('ERR_FROZEN');
    const suspended = await signedInDonor(t, where, { profile: { status: 'suspended' } });
    expect(await codeOf(suspended.as.mutation(api.donors.updateSettings, { hidden: true }))).toBe('ERR_FORBIDDEN');
    expect((await donorOf(t, frozen.donorProfileId))!.plateletOptIn).toBe(false);
    expect((await donorOf(t, suspended.donorProfileId))!.hidden).toBe(false);
  });

  it('platelets, “I’ll call them” and “Volunteers may call me directly” work with every switch off', async () => {
    const { t, where } = await setupMatching();
    const me = await signedInDonor(t, where);
    await me.as.mutation(api.donors.updateSettings, { plateletOptIn: true });
    await me.as.mutation(api.donors.updateSettings, { callMode: 'donor_calls' });
    await me.as.mutation(api.donors.updateSettings, { volunteersMayCall: true });
    expect(await donorOf(t, me.donorProfileId)).toMatchObject({
      plateletOptIn: true,
      callMode: 'donor_calls',
      volunteersMayCall: true,
      // Untouched.
      alertCapPerDay: 3,
      quietStart: '00:00',
      quietEnd: '07:00',
      urgentOverride: true,
      verifiedRequestsOnly: false,
      hidden: false,
      bloodGroup: 'B+',
      availability: 'available',
    });
    expect(await me.as.mutation(api.donors.updateSettings, {})).toBeNull();
  });

  it('the daily cap, quiet hours and the urgent override are not there while `alertLimits` is off', async () => {
    const { t, where } = await setupMatching();
    const me = await signedInDonor(t, where);
    for (const change of [
      { alertCapPerDay: 5 },
      { quietStart: '22:00' },
      { quietEnd: '06:00' },
      { urgentOverride: false },
      { verifiedRequestsOnly: true },
      // A limit sent with an "always" field changes neither.
      { plateletOptIn: true, alertCapPerDay: 5 },
    ])
      expect(await codeOf(me.as.mutation(api.donors.updateSettings, change))).toBe('ERR_NOT_FOUND');
    expect(await donorOf(t, me.donorProfileId)).toMatchObject({ alertCapPerDay: 3, plateletOptIn: false });

    await setFeatures(t, { alertLimits: true });
    await me.as.mutation(api.donors.updateSettings, { alertCapPerDay: 5 });
    await me.as.mutation(api.donors.updateSettings, { quietStart: '22:30', quietEnd: '06:00' });
    await me.as.mutation(api.donors.updateSettings, { urgentOverride: false });
    expect(await donorOf(t, me.donorProfileId)).toMatchObject({
      alertCapPerDay: 5,
      quietStart: '22:30',
      quietEnd: '06:00',
      urgentOverride: false,
    });
  });

  it('“Only verified requests” also needs slip checks (`slips`)', async () => {
    const { t, where } = await setupMatching();
    const me = await signedInDonor(t, where);
    await setFeatures(t, { alertLimits: true });
    expect(await codeOf(me.as.mutation(api.donors.updateSettings, { verifiedRequestsOnly: true }))).toBe(
      'ERR_NOT_FOUND',
    );
    await setFeatures(t, { slips: true });
    expect(await codeOf(me.as.mutation(api.donors.updateSettings, { verifiedRequestsOnly: true }))).toBe(
      'ERR_NOT_FOUND',
    );
    await setFeatures(t, { alertLimits: true, slips: true });
    await me.as.mutation(api.donors.updateSettings, { verifiedRequestsOnly: true });
    expect((await donorOf(t, me.donorProfileId))!.verifiedRequestsOnly).toBe(true);
  });

  it('checks the cap (S-20’s range, whole numbers) and the times (“HH:mm”) — and saves nothing then', async () => {
    const { t, where } = await setupMatching();
    await setFeatures(t, { alertLimits: true });
    const me = await signedInDonor(t, where);
    for (const alertCapPerDay of [0, 11, 2.5, -1])
      expect(await errorOf(me.as.mutation(api.donors.updateSettings, { alertCapPerDay }))).toMatchObject({
        code: 'ERR_VALIDATION',
        field: 'alertCapPerDay',
        messageKey: 'validation.VAL-19.invalid',
        params: { min: 1, max: 10 },
      });
    for (const field of ['quietStart', 'quietEnd'] as const)
      for (const time of ['', '7:00', '24:00', '12:60', '10pm'])
        expect(await errorOf(me.as.mutation(api.donors.updateSettings, { [field]: time }))).toMatchObject({
          code: 'ERR_VALIDATION',
          field,
        });
    // One bad field: the good one sent with it is not saved either.
    expect(
      await codeOf(me.as.mutation(api.donors.updateSettings, { urgentOverride: false, quietStart: '25:00' })),
    ).toBe('ERR_VALIDATION');
    expect(await donorOf(t, me.donorProfileId)).toMatchObject({
      alertCapPerDay: 3,
      quietStart: '00:00',
      quietEnd: '07:00',
      urgentOverride: true,
    });
    await me.as.mutation(api.donors.updateSettings, { alertCapPerDay: 1 });
    await me.as.mutation(api.donors.updateSettings, { alertCapPerDay: 10 });
    expect((await donorOf(t, me.donorProfileId))!.alertCapPerDay).toBe(10);
  });

  it('hiding the profile takes the donor out of matching at once; showing it again brings them back', async () => {
    const { t, where } = await setupMatching();
    const me = await signedInDonor(t, where);
    await me.as.mutation(api.donors.updateSettings, { hidden: true });
    expect(await donorOf(t, me.donorProfileId)).toMatchObject({ hidden: true, live: false });
    expect(await me.as.query(api.donors.getMine, {})).toMatchObject({ live: false, donor: { hidden: true } });

    const hiddenRequest = await postRequest(t, where);
    await t.mutation(internal.matching.startRequest, { requestId: hiddenRequest.requestId });
    const alerted = await t.run((ctx) => ctx.db.query('responses').collect());
    expect(alerted.map((r) => r.donorProfileId)).not.toContain(me.donorProfileId);

    await me.as.mutation(api.donors.updateSettings, { hidden: false });
    expect(await donorOf(t, me.donorProfileId)).toMatchObject({ hidden: false, live: true });
    const shownRequest = await postRequest(t, where);
    await t.mutation(internal.matching.startRequest, { requestId: shownRequest.requestId });
    const after = await t.run((ctx) => ctx.db.query('responses').collect());
    expect(after.filter((r) => r.requestId === shownRequest.requestId).map((r) => r.donorProfileId)).toContain(
      me.donorProfileId,
    );
  });

  it('a practice donor changes only their own practice profile', async () => {
    const { t, where } = await setupMatching();
    const practice = await signedInDonor(t, where, { isDemo: true, profile: { isDemo: true } });
    const real = await signedInDonor(t, where);
    await practice.as.mutation(api.donors.updateSettings, { plateletOptIn: true });
    expect((await donorOf(t, practice.donorProfileId))!.plateletOptIn).toBe(true);
    expect((await donorOf(t, real.donorProfileId))!.plateletOptIn).toBe(false);
  });
});

describe('donors.getMine — what SCR-D05 shows', () => {
  it('the donor’s choices and the cap range, never a phone number', async () => {
    const { t, where } = await setupMatching();
    const me = await signedInDonor(t, where, { volunteersMayCall: true, quietStart: '23:00', alertCapPerDay: 4 });
    const mine = await me.as.query(api.donors.getMine, {});
    expect(mine).toMatchObject({
      alertCapRange: { min: 1, max: 10 },
      donor: {
        plateletOptIn: false,
        callMode: 'mutual',
        volunteersMayCall: true,
        verifiedRequestsOnly: false,
        alertCapPerDay: 4,
        quietStart: '23:00',
        quietEnd: '07:00',
        urgentOverride: true,
        hidden: false,
      },
    });
    expect(JSON.stringify(mine)).not.toMatch(/\+?8801\d{9}|01\d{9}/);
  });

  it('null before donor setup', async () => {
    const t = makeT();
    const { as, userId } = await signIn(t, 'before-setup@example.com');
    await insertProfile(t, userId);
    expect(await as.query(api.donors.getMine, {})).toBeNull();
  });
});

describe('“Only verified requests” counts only while slip checks are on (Q-087)', () => {
  it('matching: alerted while `slips` is off; waits for a verified request once it is on', async () => {
    const { t, where } = await setupMatching();
    const choosy = await donor(t, where, { verifiedRequestsOnly: true });
    const first = await postRequest(t, where);
    await t.mutation(internal.matching.startRequest, { requestId: first.requestId });
    const firstAlerts = await t.run((ctx) => ctx.db.query('responses').collect());
    expect(firstAlerts.map((r) => r.donorProfileId)).toContain(choosy.donorProfileId);

    await setFeatures(t, { slips: true });
    const second = await postRequest(t, where);
    await t.mutation(internal.matching.startRequest, { requestId: second.requestId });
    const secondAlerts = (await t.run((ctx) => ctx.db.query('responses').collect())).filter(
      (r) => r.requestId === second.requestId,
    );
    expect(secondAlerts.map((r) => r.donorProfileId)).not.toContain(choosy.donorProfileId);
  });

  it('donor search: a volunteer can ask the donor while `slips` is off, not once it is on', async () => {
    const { t, where } = await setupMatching();
    const volunteer = await approvedVolunteer(t, where);
    const { requestId } = await postRequest(t, where);
    const choosy = await donor(t, where, { verifiedRequestsOnly: true, profile: { firstName: 'Choosy' } });
    const search = () =>
      volunteer.as.mutation(api.volunteers.searchDonors, {
        requestId,
        availableNow: true,
        eligibleNow: true,
        platelets: false,
      });
    expect((await search()).find((r) => r.donorProfileId === choosy.donorProfileId)).toMatchObject({ canAsk: true });
    await setFeatures(t, { slips: true });
    expect((await search()).find((r) => r.donorProfileId === choosy.donorProfileId)).toMatchObject({ canAsk: false });
  });
});
