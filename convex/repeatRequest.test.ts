/**
 * "Request again" (F-210, US-R15, Q-082): `requests.repeatDraft` and the `canRepeat` facts on SCR-M04
 * (`requests.listMine`) and SCR-M03 (`requests.getForOwner`) — who may, what is copied (never the contact number nor
 * needed-by), a hospital no longer listed, and the practice line. Fake timers keep the push component from calling Expo.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { api } from './_generated/api';
import type { Id } from './_generated/dataModel';
import { readAppError } from './_lib/errors';
import { defaultSettings } from './rules/settings';
import {
  approvedVolunteer,
  insertProfile,
  requestArgs,
  setupMatching,
  signIn,
  type MatchPlaces,
  type ProfileOverrides,
  type T,
} from './test.setup';

const NOW = Date.UTC(2026, 11, 1, 4, 0); // 10:00 in Dhaka
/** The contact number in `requestArgs`, as stored. */
const CONTACT_PHONE = '+8801812345678';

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

let people = 0;
async function person(t: T, overrides: ProfileOverrides = {}) {
  people += 1;
  const { as, userId } = await signIn(t, `repeat-person${people}@example.com`);
  const profileId = await insertProfile(t, userId, { phoneVerified: true, ...overrides });
  return { as, profileId };
}

const hospital = (t: T, where: MatchPlaces) =>
  t.run((ctx) =>
    ctx.db.insert('hospitals', {
      nameEn: 'Chattogram Medical College Hospital',
      nameBn: 'চট্টগ্রাম মেডিকেল কলেজ হাসপাতাল',
      aliases: ['CMCH'],
      searchText: 'chattogram medical college hospital cmch',
      type: 'hospital',
      divisionId: where.divisionId,
      districtId: where.districtId,
      upazilaId: where.upazilaId,
      lat: 22.359812,
      lng: 91.830634,
      active: true,
      isDemo: false,
    }),
  );

/** The switch on and a family's request (typed place, patient details), closed as not needed. */
async function scene(overrides: Record<string, unknown> = {}) {
  const { t, where } = await setupMatching();
  await setFeatures(t, { repeatRequest: true });
  const family = await person(t, { phone: CONTACT_PHONE });
  const { requestId } = await family.as.mutation(
    api.requests.create,
    requestArgs(where, {
      bloodGroup: 'O-',
      unitsNeeded: 3,
      ward: 'Ward 12, bed 4',
      note: 'Thalassaemia',
      ...overrides,
    }),
  );
  return { t, where, family, requestId };
}

const close = (as: Awaited<ReturnType<typeof person>>['as'], requestId: Id<'requests'>) =>
  as.mutation(api.requests.close, { requestId, reason: 'not_needed' });

const closedItems = async (as: Awaited<ReturnType<typeof person>>['as']) =>
  (await as.query(api.requests.listMine, { status: 'closed', paginationOpts: { numItems: 10, cursor: null } })).page;

describe('requests.repeatDraft', () => {
  it('signed out is refused', async () => {
    const { t, requestId } = await scene();
    expect(await codeOf(t.query(api.requests.repeatDraft, { requestId }))).toBe('ERR_UNAUTHENTICATED');
  });

  it('copies a closed request — never the contact number nor needed-by', async () => {
    const { where, family, requestId } = await scene();
    expect(await family.as.query(api.requests.repeatDraft, { requestId })).toBeNull(); // still open
    await close(family.as, requestId);
    const draft = await family.as.query(api.requests.repeatDraft, { requestId });
    expect(draft).toEqual({
      bloodGroup: 'O-',
      component: 'whole_blood',
      isDengue: false,
      unitsNeeded: 3,
      hospital: null,
      divisionId: where.divisionId,
      districtId: where.districtId,
      upazilaId: where.upazilaId,
      placeText: 'Max Hospital, Mehedibag',
      patientName: 'Amina Begum',
      ward: 'Ward 12, bed 4',
      note: 'Thalassaemia',
    });
    expect(JSON.stringify(draft)).not.toContain('1812345678');
  });

  it('a listed hospital comes back as chosen; one no longer listed leaves its district and thana', async () => {
    const { t, where } = await setupMatching();
    await setFeatures(t, { repeatRequest: true });
    const family = await person(t);
    const hospitalId = await hospital(t, where);
    const { requestId } = await family.as.mutation(
      api.requests.create,
      requestArgs(where, { hospitalId, patientName: undefined, isDengue: true, component: 'platelets' }),
    );
    await close(family.as, requestId);
    expect(await family.as.query(api.requests.repeatDraft, { requestId })).toMatchObject({
      component: 'platelets',
      isDengue: true,
      hospital: {
        _id: hospitalId,
        nameEn: 'Chattogram Medical College Hospital',
        nameBn: 'চট্টগ্রাম মেডিকেল কলেজ হাসপাতাল',
        divisionId: where.divisionId,
        districtId: where.districtId,
        upazila: { _id: where.upazilaId, nameEn: expect.any(String), nameBn: expect.any(String) },
      },
      placeText: null,
      patientName: null,
    });
    await t.run((ctx) => ctx.db.patch(hospitalId, { active: false }));
    expect(await family.as.query(api.requests.repeatDraft, { requestId })).toMatchObject({
      hospital: null,
      districtId: where.districtId,
      upazilaId: where.upazilaId,
      placeText: null,
    });
  });

  it('null for anyone else, a bad id, practice, a frozen account, a removed or hidden request, and while off', async () => {
    const { t, family, requestId } = await scene();
    await close(family.as, requestId);
    const other = await person(t, { phone: '+8801712345679' });
    expect(await other.as.query(api.requests.repeatDraft, { requestId })).toBeNull();
    expect(await family.as.query(api.requests.repeatDraft, { requestId: 'not-an-id' })).toBeNull();
    const practice = await person(t, { isDemo: true, phone: '+8801712345680' });
    expect(await practice.as.query(api.requests.repeatDraft, { requestId })).toBeNull();

    await t.run((ctx) => ctx.db.patch(family.profileId, { status: 'frozen' }));
    expect(await family.as.query(api.requests.repeatDraft, { requestId })).toBeNull();
    await t.run((ctx) => ctx.db.patch(family.profileId, { status: 'active' }));
    expect(await family.as.query(api.requests.repeatDraft, { requestId })).not.toBeNull();

    await t.run((ctx) => ctx.db.patch(requestId, { hiddenByModerator: true }));
    expect(await family.as.query(api.requests.repeatDraft, { requestId })).toBeNull();
    await t.run((ctx) => ctx.db.patch(requestId, { hiddenByModerator: false, closeReason: 'removed' }));
    expect(await family.as.query(api.requests.repeatDraft, { requestId })).toBeNull();
    await t.run((ctx) => ctx.db.patch(requestId, { closeReason: 'expired' }));
    expect(await family.as.query(api.requests.repeatDraft, { requestId })).not.toBeNull();

    await setFeatures(t, { repeatRequest: false });
    expect(await family.as.query(api.requests.repeatDraft, { requestId })).toBeNull();
  });

  it('a volunteer’s post: not by the volunteer while they hold it; by the family once they took it over', async () => {
    const { t, where } = await setupMatching();
    await setFeatures(t, { repeatRequest: true, volunteerPost: true });
    const volunteer = await approvedVolunteer(t, where);
    const post = (n: number) =>
      volunteer.as.mutation(
        api.requests.create,
        requestArgs(where, { source: 'volunteer_paste', aiAssisted: true, clientId: `repeat-post-${n}` }),
      );
    const held = (await post(1)).requestId;
    await volunteer.as.mutation(api.requests.close, { requestId: held, reason: 'not_needed' });
    expect(await volunteer.as.query(api.requests.repeatDraft, { requestId: held })).toBeNull();
    expect((await closedItems(volunteer.as)).find((item) => item.requestId === held)?.canRepeat).toBe(false);

    const taken = (await post(2)).requestId;
    const family = await person(t, { phone: CONTACT_PHONE });
    await family.as.mutation(api.requests.claimFamilyPost, { requestId: taken });
    await close(family.as, taken);
    expect(await family.as.query(api.requests.repeatDraft, { requestId: taken })).toMatchObject({ bloodGroup: 'B+' });
  });
});

describe('canRepeat on SCR-M04 and SCR-M03', () => {
  it('only on the caller’s closed request, while the switch is on and the account is active', async () => {
    const { t, family, requestId } = await scene();
    const owner = () => family.as.query(api.requests.getForOwner, { requestId });
    const active = await family.as.query(api.requests.listMine, {
      status: 'active',
      paginationOpts: { numItems: 10, cursor: null },
    });
    expect(active.page.map((item) => item.canRepeat)).toEqual([false]);
    expect((await owner()).canRepeat).toBe(false);

    await close(family.as, requestId);
    expect((await closedItems(family.as)).map((item) => item.canRepeat)).toEqual([true]);
    expect((await owner()).canRepeat).toBe(true);

    await t.run((ctx) => ctx.db.patch(family.profileId, { status: 'frozen' }));
    expect((await closedItems(family.as)).map((item) => item.canRepeat)).toEqual([false]);
    expect((await owner()).canRepeat).toBe(false);
    await t.run((ctx) => ctx.db.patch(family.profileId, { status: 'active' }));

    await setFeatures(t, { repeatRequest: false });
    expect((await closedItems(family.as)).map((item) => item.canRepeat)).toEqual([false]);
    expect((await owner()).canRepeat).toBe(false);
  });
});
