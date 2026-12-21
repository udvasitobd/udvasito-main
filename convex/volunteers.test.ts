/**
 * Volunteer application (SCR-V01, story V01): `volunteers.apply`, `volunteers.getMine` — verified phone required,
 * VAL-16, the number-display consent, NTF-17 to the admins once, and practice-area isolation.
 * Fake timers keep the push component from calling Expo.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { api } from './_generated/api';
import type { Id } from './_generated/dataModel';
import { readAppError } from './_lib/errors';
import { insertPlaces, insertProfile, makeT, signIn, type ProfileOverrides, type T } from './test.setup';

const CONSENT = '2026-11-28-pilot';

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(Date.UTC(2026, 10, 28, 6, 0));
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

let people = 0;
async function person(t: T, overrides: ProfileOverrides = {}) {
  people += 1;
  const { as, userId } = await signIn(t, `volunteer-apply${people}@example.com`);
  const profileId = await insertProfile(t, userId, { phoneVerified: true, firstName: `Person${people}`, ...overrides });
  return { as, profileId };
}

/** Chattogram (Kotwali) plus a thana in Cox's Bazar. */
async function scene() {
  const t = makeT();
  const where = await insertPlaces(t);
  const ukhia = await t.run((ctx) =>
    ctx.db.insert('places', {
      level: 'upazila',
      code: '202294',
      nameEn: 'Ukhia',
      nameBn: 'উখিয়া',
      parentId: where.otherDistrict,
      lat: 21.28,
      lng: 92.1,
      isMetroThana: false,
      neighbourIds: [],
    }),
  );
  return { t, where: { ...where, ukhia } };
}

const answers = (upazilaIds: Id<'places'>[], districtIds: Id<'places'>[] = []) => ({
  upazilaIds,
  districtIds,
  institution: '  CU Medical  ',
  motivation: '  I want families to find blood fast.  ',
  consentVersion: CONSENT,
});

const volunteerRow = (t: T, profileId: Id<'profiles'>) =>
  t.run((ctx) =>
    ctx.db
      .query('volunteerProfiles')
      .withIndex('by_profile', (q) => q.eq('profileId', profileId))
      .unique(),
  );
const ntf17 = (t: T) =>
  t.run(async (ctx) => (await ctx.db.query('notifications').collect()).filter((n) => n.template === 'NTF-17'));
const appliedEvents = (t: T) =>
  t.run((ctx) =>
    ctx.db
      .query('events')
      .withIndex('by_name', (q) => q.eq('name', 'volunteer_applied'))
      .collect(),
  );

describe('access', () => {
  it('needs a signed-in member; a frozen account can look but not apply', async () => {
    const { t, where } = await scene();
    expect(await errorOf(t.query(api.volunteers.getMine, {}))).toBe('ERR_UNAUTHENTICATED');
    expect(await errorOf(t.mutation(api.volunteers.apply, answers([where.upazilaId])))).toBe('ERR_UNAUTHENTICATED');
    const { as } = await person(t, { status: 'frozen' });
    expect(await as.query(api.volunteers.getMine, {})).toBeNull();
    expect(await errorOf(as.mutation(api.volunteers.apply, answers([where.upazilaId])))).toBe('ERR_FROZEN');
  });

  it('a verified phone is required', async () => {
    const { t, where } = await scene();
    const { as, profileId } = await person(t, { phoneVerified: false });
    expect(await errorOf(as.mutation(api.volunteers.apply, answers([where.upazilaId])))).toBe('ERR_PHONE_NOT_VERIFIED');
    expect(await volunteerRow(t, profileId)).toBeNull();
  });
});

describe('volunteers.apply', () => {
  it('saves a pending application with the consent, alerts the admins and returns it to the applicant', async () => {
    const { t, where } = await scene();
    const admin = await person(t, { role: 'admin', language: 'bn' });
    await person(t); // a member hears nothing
    const { as, profileId } = await person(t, { language: 'en' });

    expect(await as.mutation(api.volunteers.apply, answers([where.upazilaId, where.ukhia]))).toBeNull();

    expect(await volunteerRow(t, profileId)).toMatchObject({
      status: 'pending',
      upazilaIds: [where.upazilaId, where.ukhia],
      districtIds: [],
      institution: 'CU Medical',
      motivation: 'I want families to find blood fast.',
      numberDisplayConsentAt: expect.any(Number),
      onDuty: false,
      activeClaims: 0,
      isDemo: false,
    });
    const consents = await t.run((ctx) =>
      ctx.db
        .query('consents')
        .withIndex('by_profile_kind', (q) => q.eq('profileId', profileId).eq('kind', 'volunteer_number_display'))
        .collect(),
    );
    expect(consents).toMatchObject([{ version: CONSENT, lang: 'en' }]);
    expect((await ntf17(t)).map((n) => n.recipientId)).toEqual([admin.profileId]);
    expect((await appliedEvents(t)).map((e) => e.props)).toEqual([{ upazilas: 2, districts: 0, again: false }]);

    const mine = await as.query(api.volunteers.getMine, {});
    expect(mine).toMatchObject({
      status: 'pending',
      institution: 'CU Medical',
      onDuty: false,
      onDutySince: null,
      reviewReason: null,
    });
    expect(mine?.areas.map((a) => [a.nameEn, a.level])).toEqual([
      ['Kotwali', 'upazila'],
      ['Ukhia', 'upazila'],
    ]);
    expect(JSON.stringify(mine)).not.toContain('+880');
  });

  it('a whole district covers its thanas, which are then dropped', async () => {
    const { t, where } = await scene();
    const { as, profileId } = await person(t);
    await as.mutation(api.volunteers.apply, answers([where.upazilaId, where.ukhia], [where.districtId]));
    expect(await volunteerRow(t, profileId)).toMatchObject({
      upazilaIds: [where.ukhia],
      districtIds: [where.districtId],
    });
  });

  it.each([
    ['no area', { upazilaIds: [], districtIds: [] }, 'validation.VAL-16.areas'],
    ['a short reason', { motivation: 'help' }, 'validation.VAL-16.motivation'],
    ['a long institution', { institution: 'x'.repeat(81) }, 'validation.VAL-22.invalid'],
    ['an old consent text', { consentVersion: '2026-01-01-old' }, 'ERR_CONSENT_REQUIRED'],
  ])('refuses %s', async (_case, change, expected) => {
    const { t, where } = await scene();
    const { as, profileId } = await person(t);
    expect(await errorOf(as.mutation(api.volunteers.apply, { ...answers([where.upazilaId]), ...change }))).toBe(
      expected,
    );
    expect(await volunteerRow(t, profileId)).toBeNull();
  });

  it('refuses a place of the wrong level', async () => {
    const { t, where } = await scene();
    const { as } = await person(t);
    expect(await errorOf(as.mutation(api.volunteers.apply, answers([where.districtId])))).toBe(
      'validation.VAL-16.areas',
    );
    expect(await errorOf(as.mutation(api.volunteers.apply, answers([], [where.divisionId])))).toBe(
      'validation.VAL-16.areas',
    );
  });

  it('sending again while pending replaces the answers without alerting the admins twice', async () => {
    const { t, where } = await scene();
    await person(t, { role: 'superadmin' });
    const { as, profileId } = await person(t);
    await as.mutation(api.volunteers.apply, answers([where.upazilaId]));
    await as.mutation(api.volunteers.apply, { ...answers([where.ukhia]), institution: undefined });
    expect(await volunteerRow(t, profileId)).toMatchObject({ status: 'pending', upazilaIds: [where.ukhia] });
    expect((await volunteerRow(t, profileId))?.institution).toBeUndefined();
    expect(await ntf17(t)).toHaveLength(1);
    expect(await appliedEvents(t)).toHaveLength(1);
    const consents = await t.run(async (ctx) => (await ctx.db.query('consents').collect()).length);
    expect(consents).toBe(1);
  });

  it('after a rejection the applicant sees the reason and may apply again', async () => {
    const { t, where } = await scene();
    const admin = await person(t, { role: 'admin' });
    const { as, profileId } = await person(t);
    await as.mutation(api.volunteers.apply, answers([where.upazilaId]));
    const row = await volunteerRow(t, profileId);
    await t.run((ctx) =>
      ctx.db.patch(row!._id, {
        status: 'rejected',
        reviewedBy: admin.profileId,
        reviewedAt: Date.now(),
        reviewReason: 'Please apply after the campus training',
      }),
    );
    expect((await as.query(api.volunteers.getMine, {}))?.reviewReason).toBe('Please apply after the campus training');

    await as.mutation(api.volunteers.apply, answers([where.upazilaId]));
    expect(await volunteerRow(t, profileId)).toMatchObject({ status: 'pending' });
    expect((await volunteerRow(t, profileId))?.reviewReason).toBeUndefined();
    expect(await ntf17(t)).toHaveLength(2);
    expect((await appliedEvents(t)).map((e) => e.props?.again)).toEqual([false, true]);
  });

  it('an approved volunteer is not sent back to pending', async () => {
    const { t, where } = await scene();
    const { as, profileId } = await person(t, { role: 'volunteer' });
    await as.mutation(api.volunteers.apply, answers([where.upazilaId]));
    const row = await volunteerRow(t, profileId);
    await t.run((ctx) => ctx.db.patch(row!._id, { status: 'approved', onDuty: true, onDutySince: Date.now() }));
    await as.mutation(api.volunteers.apply, answers([where.ukhia]));
    expect(await volunteerRow(t, profileId)).toMatchObject({
      status: 'approved',
      onDuty: true,
      upazilaIds: [where.upazilaId],
    });
  });

  it('a practice application reaches only practice admins', async () => {
    const { t, where } = await scene();
    await person(t, { role: 'admin' });
    const practiceAdmin = await person(t, { role: 'admin', isDemo: true, practiceId: 'P-01' });
    const { as, profileId } = await person(t, { isDemo: true, practiceId: 'P-02' });
    await as.mutation(api.volunteers.apply, answers([where.upazilaId]));
    expect(await volunteerRow(t, profileId)).toMatchObject({ isDemo: true });
    expect((await ntf17(t)).map((n) => [n.recipientId, n.isDemo])).toEqual([[practiceAdmin.profileId, true]]);
    expect((await appliedEvents(t)).map((e) => e.isDemo)).toEqual([true]);
  });
});
