/**
 * Volunteer duty (SCR-V02 top, SCR-M01 card, F-702, story V09, Q-044): `volunteers.setOnDuty`, `volunteers.setAreas`
 * and NTF-03 to the on-duty volunteers whose areas cover a new request (`internal.matching.startRequest`).
 * Fake timers keep the push component from calling Expo; the tests run `startRequest` themselves.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { formatDhakaDeadline } from '../src/lib/dates';

import { api, internal } from './_generated/api';
import type { Doc, Id } from './_generated/dataModel';
import type { MutationCtx } from './_generated/server';
import { readAppError } from './_lib/errors';
import { pushNotifications } from './_lib/push';
import {
  insertProfile,
  postRequest,
  setupMatching,
  signIn,
  type MatchPlaces,
  type ProfileOverrides,
  type T,
} from './test.setup';

const HOUR = 60 * 60 * 1000;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(Date.UTC(2026, 10, 28, 4, 0)); // 10:00 in Dhaka
});
afterEach(() => {
  vi.useRealTimers();
});

async function errorOf(promise: Promise<unknown>): Promise<string | null> {
  try {
    await promise;
    return null;
  } catch (error) {
    const data = readAppError(error);
    if (!data) return `non-app error: ${String(error)}`;
    return data.code === 'ERR_VALIDATION' ? (data.messageKey ?? data.code) : data.code;
  }
}

type VolunteerOptions = {
  profile?: ProfileOverrides;
  volunteer?: Partial<Omit<Doc<'volunteerProfiles'>, '_id' | '_creationTime' | 'profileId'>>;
};

let people = 0;
/** A signed-in approved volunteer covering Kotwali, off duty unless told otherwise. */
async function volunteer(t: T, where: MatchPlaces, options: VolunteerOptions = {}) {
  people += 1;
  const isDemo = options.profile?.isDemo ?? false;
  const { as, userId } = await signIn(t, `duty${people}@example.com`);
  const profileId = await insertProfile(t, userId, {
    name: `Volunteer ${people}`,
    firstName: `Vol${people}`,
    phone: `+88019${String(people).padStart(8, '0')}`,
    phoneVerified: true,
    role: 'volunteer',
    ...options.profile,
  });
  const volunteerProfileId = await t.run((ctx) =>
    ctx.db.insert('volunteerProfiles', {
      profileId,
      status: 'approved',
      upazilaIds: [where.upazilaId],
      districtIds: [],
      motivation: 'I want families to find blood fast.',
      numberDisplayConsentAt: Date.now(),
      onDuty: false,
      activeClaims: 0,
      isDemo,
      ...options.volunteer,
    }),
  );
  return { as, profileId, volunteerProfileId };
}

const row = (t: T, id: Id<'volunteerProfiles'>) => t.run((ctx) => ctx.db.get(id));
const dutyEvents = (t: T) =>
  t.run(async (ctx) =>
    (
      await ctx.db
        .query('events')
        .withIndex('by_name', (q) => q.eq('name', 'volunteer_duty_changed'))
        .collect()
    ).map((e) => e.props),
  );
const ntf03 = (t: T) =>
  t.run(async (ctx) => (await ctx.db.query('notifications').collect()).filter((n) => n.template === 'NTF-03'));
const start = (t: T, requestId: Id<'requests'>) => t.mutation(internal.matching.startRequest, { requestId });

/** A registered phone, so the alert's words reach the push component (the `notifications` row keeps none). */
const withPhone = (t: T, profileId: Id<'profiles'>) =>
  t.run((ctx) =>
    pushNotifications.recordToken(ctx as unknown as MutationCtx, {
      userId: profileId,
      pushToken: `ExponentPushToken[token-${profileId}]`,
    }),
  );
const pushedTo = async (t: T, profileId: Id<'profiles'>) => {
  const list = await t.run((ctx) =>
    pushNotifications.getNotificationsForUser(ctx as unknown as MutationCtx, { userId: profileId }),
  );
  expect(list).toHaveLength(1);
  return list[0]!;
};

describe('access', () => {
  it('needs a signed-in volunteer', async () => {
    const { t } = await setupMatching();
    expect(await errorOf(t.mutation(api.volunteers.setOnDuty, { onDuty: true }))).toBe('ERR_UNAUTHENTICATED');
    const { as, userId } = await signIn(t, 'member@example.com');
    await insertProfile(t, userId, { phoneVerified: true });
    expect(await errorOf(as.mutation(api.volunteers.setOnDuty, { onDuty: true }))).toBe('ERR_FORBIDDEN');
    expect(await errorOf(as.mutation(api.volunteers.setAreas, { upazilaIds: [], districtIds: [] }))).toBe(
      'ERR_FORBIDDEN',
    );
  });

  it('an admin who never applied, or whose application is not approved, cannot go on duty', async () => {
    const { t, where } = await setupMatching();
    const { as, userId } = await signIn(t, 'admin@example.com');
    await insertProfile(t, userId, { role: 'admin', phoneVerified: true });
    expect(await errorOf(as.mutation(api.volunteers.setOnDuty, { onDuty: true }))).toBe('ERR_FORBIDDEN');
    const pending = await volunteer(t, where, { profile: { role: 'admin' }, volunteer: { status: 'pending' } });
    expect(await errorOf(pending.as.mutation(api.volunteers.setOnDuty, { onDuty: true }))).toBe('ERR_FORBIDDEN');
  });
});

describe('volunteers.setOnDuty', () => {
  it('goes on duty with the time, and off again; the same switch twice logs once', async () => {
    const { t, where } = await setupMatching();
    const { as, volunteerProfileId } = await volunteer(t, where);
    await as.mutation(api.volunteers.setOnDuty, { onDuty: true });
    const on = await row(t, volunteerProfileId);
    expect(on?.onDuty).toBe(true);
    expect(on?.onDutySince).toBeGreaterThanOrEqual(Date.UTC(2026, 10, 28, 4, 0));
    expect(await as.query(api.volunteers.getMine, {})).toMatchObject({ onDuty: true, onDutySince: on?.onDutySince });

    await as.mutation(api.volunteers.setOnDuty, { onDuty: true });
    await as.mutation(api.volunteers.setOnDuty, { onDuty: false });
    const off = await row(t, volunteerProfileId);
    expect(off?.onDuty).toBe(false);
    expect(off?.onDutySince).toBeUndefined();
    expect(await dutyEvents(t)).toEqual([{ onDuty: true }, { onDuty: false }]);
  });

  it('going on duty needs a verified number; going off never does', async () => {
    const { t, where } = await setupMatching();
    const unverified = await volunteer(t, where, { profile: { phoneVerified: false } });
    expect(await errorOf(unverified.as.mutation(api.volunteers.setOnDuty, { onDuty: true }))).toBe(
      'ERR_PHONE_NOT_VERIFIED',
    );
    const stillOn = await volunteer(t, where, { profile: { phoneVerified: false }, volunteer: { onDuty: true } });
    await stillOn.as.mutation(api.volunteers.setOnDuty, { onDuty: false });
    expect((await row(t, stillOn.volunteerProfileId))?.onDuty).toBe(false);
  });

  it('an admin with an approved application may go on duty', async () => {
    const { t, where } = await setupMatching();
    const admin = await volunteer(t, where, { profile: { role: 'admin' } });
    await admin.as.mutation(api.volunteers.setOnDuty, { onDuty: true });
    expect((await row(t, admin.volunteerProfileId))?.onDuty).toBe(true);
  });
});

describe('volunteers.setAreas', () => {
  it('replaces the areas; a thana inside a whole district is dropped', async () => {
    const { t, where } = await setupMatching();
    const { as, volunteerProfileId } = await volunteer(t, where);
    await as.mutation(api.volunteers.setAreas, {
      upazilaIds: [where.panchlaish, where.upazilaId],
      districtIds: [where.otherDistrict],
    });
    expect(await row(t, volunteerProfileId)).toMatchObject({
      upazilaIds: [where.panchlaish, where.upazilaId],
      districtIds: [where.otherDistrict],
    });
    await as.mutation(api.volunteers.setAreas, { upazilaIds: [where.panchlaish], districtIds: [where.districtId] });
    expect(await row(t, volunteerProfileId)).toMatchObject({ upazilaIds: [], districtIds: [where.districtId] });
  });

  it('refuses no area or a place of the wrong level', async () => {
    const { t, where } = await setupMatching();
    const { as, volunteerProfileId } = await volunteer(t, where);
    expect(await errorOf(as.mutation(api.volunteers.setAreas, { upazilaIds: [], districtIds: [] }))).toBe(
      'validation.VAL-16.areas',
    );
    expect(
      await errorOf(as.mutation(api.volunteers.setAreas, { upazilaIds: [where.districtId], districtIds: [] })),
    ).toBe('validation.VAL-16.areas');
    expect((await row(t, volunteerProfileId))?.upazilaIds).toEqual([where.upazilaId]);
  });
});

describe('NTF-03 at publish', () => {
  it('reaches on-duty volunteers whose thana or whole district covers the request — nobody else', async () => {
    const { t, where } = await setupMatching();
    const thana = await volunteer(t, where, { volunteer: { onDuty: true } });
    const district = await volunteer(t, where, {
      volunteer: { onDuty: true, upazilaIds: [], districtIds: [where.districtId] },
    });
    await volunteer(t, where); // off duty
    await volunteer(t, where, { volunteer: { onDuty: true, upazilaIds: [where.panchlaish] } });
    await volunteer(t, where, { volunteer: { onDuty: true, upazilaIds: [], districtIds: [where.otherDistrict] } });
    await volunteer(t, where, { volunteer: { onDuty: true, status: 'revoked' } });
    await withPhone(t, thana.profileId);
    const { requestId } = await postRequest(t, where);
    await start(t, requestId);

    const alerts = await ntf03(t);
    expect(alerts.map((n) => n.recipientId).sort()).toEqual([thana.profileId, district.profileId].sort());
    expect(alerts.every((n) => n.requestId === requestId && !n.isDemo)).toBe(true);
    const request = await t.run((ctx) => ctx.db.get(requestId));
    const pushed = await pushedTo(t, thana.profileId);
    expect(pushed.title).toBe('New request in Kotwali: B+ Whole blood');
    expect(pushed.body).toBe(
      `Max Hospital, Mehedibag · needed by ${formatDhakaDeadline(request!.neededBy, Date.now(), 'en')}`,
    );
    expect(pushed.data.url).toBe(`/volunteer/request/${requestId}`);
    expect(pushed.channelId).toBe('blood-requests');
    expect(JSON.stringify(pushed)).not.toMatch(/01812345678|Amina|Karim/);
  });

  it('in Bangla, and "Not sure" in words', async () => {
    const { t, where } = await setupMatching();
    const bn = await volunteer(t, where, { profile: { language: 'bn' }, volunteer: { onDuty: true } });
    await withPhone(t, bn.profileId);
    const neededBy = Date.now() + 3 * HOUR;
    const { requestId } = await postRequest(t, where, { bloodGroup: 'not_sure', neededBy });
    await start(t, requestId);
    const pushed = await pushedTo(t, bn.profileId);
    expect(pushed.title).toBe('কোতোয়ালী-এ নতুন অনুরোধ: নিশ্চিত নই সম্পূর্ণ রক্ত');
    expect(pushed.body).toBe(`Max Hospital, Mehedibag · ${formatDhakaDeadline(neededBy, Date.now(), 'bn')}-এর মধ্যে`);
  });

  it('skips the requester, blocked pairs, suspended or unverified volunteers, and the other world', async () => {
    const { t, where } = await setupMatching();
    await volunteer(t, where, { profile: { status: 'suspended' }, volunteer: { onDuty: true } });
    await volunteer(t, where, { profile: { phoneVerified: false }, volunteer: { onDuty: true } });
    await volunteer(t, where, { profile: { isDemo: true, practiceId: 'P-01' }, volunteer: { onDuty: true } });
    const blocked = await volunteer(t, where, { volunteer: { onDuty: true } });
    const { requestId } = await postRequest(t, where);
    const request = await t.run((ctx) => ctx.db.get(requestId));
    const requesterId = request!.requesterId;
    await t.run(async (ctx) => {
      await ctx.db.insert('blocks', { blockerId: requesterId, blockedId: blocked.profileId });
      await ctx.db.insert('volunteerProfiles', {
        profileId: requesterId,
        status: 'approved',
        upazilaIds: [where.upazilaId],
        districtIds: [],
        motivation: 'I want families to find blood fast.',
        numberDisplayConsentAt: Date.now(),
        onDuty: true,
        activeClaims: 0,
        isDemo: false,
      });
    });
    await start(t, requestId);
    expect(await ntf03(t)).toEqual([]);
  });

  it('a practice request reaches practice volunteers only', async () => {
    const { t, where } = await setupMatching();
    await volunteer(t, where, { volunteer: { onDuty: true } });
    const practice = await volunteer(t, where, {
      profile: { isDemo: true, practiceId: 'P-02' },
      volunteer: { onDuty: true },
    });
    const { requestId } = await postRequest(t, where, {}, { isDemo: true, practiceId: 'P-03' });
    await start(t, requestId);
    expect((await ntf03(t)).map((n) => [n.recipientId, n.isDemo])).toEqual([[practice.profileId, true]]);
  });
});
