/**
 * Edit profile (F-105, US-D13, Q-086; specs §6.1 `profiles.updateProfile`, SCR-M06; switch `editProfile`): the name
 * and the mobile number, checked as at onboarding; a new number needs a new verification — the donor stops getting
 * requests, an on-duty volunteer goes off duty and every verification still in progress stops.
 */
import { describe, expect, it } from 'vitest';

import { api } from './_generated/api';
import type { Id } from './_generated/dataModel';
import { readAppError } from './_lib/errors';
import { defaultSettings } from './rules/settings';
import {
  approvedVolunteer,
  donor,
  insertProfile,
  makeT,
  setupMatching,
  signIn,
  type ProfileOverrides,
  type T,
} from './test.setup';

const errorOf = async (promise: Promise<unknown>) => {
  try {
    await promise;
    return null;
  } catch (error) {
    return readAppError(error) ?? { code: `non-app error: ${String(error)}` };
  }
};
const codeOf = async (promise: Promise<unknown>) => (await errorOf(promise))?.code ?? null;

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
/** A signed-in member with a verified number, with the switch on unless told otherwise. */
async function member(t: T, overrides: ProfileOverrides = {}, editProfile = true) {
  people += 1;
  await setFeatures(t, { editProfile });
  const { as, userId } = await signIn(t, `edit${people}@example.com`);
  const profileId = await insertProfile(t, userId, {
    phoneVerified: true,
    phoneVerifiedAt: Date.now() - 1000,
    phoneVerifiedVia: 'telegram',
    ...overrides,
  });
  return { as, profileId };
}

const profileOf = (t: T, profileId: Id<'profiles'>) => t.run((ctx) => ctx.db.get(profileId));

describe('profiles.updateProfile', () => {
  it('needs a session and a finished profile', async () => {
    const t = makeT();
    await setFeatures(t, { editProfile: true });
    expect(await codeOf(t.mutation(api.profiles.updateProfile, { name: 'Karim Hossain' }))).toBe('ERR_UNAUTHENTICATED');
    const { as } = await signIn(t, 'no-profile@example.com');
    expect(await codeOf(as.mutation(api.profiles.updateProfile, { name: 'Karim Hossain' }))).toBe(
      'ERR_CONSENT_REQUIRED',
    );
  });

  it('only an active account with the current consent', async () => {
    const t = makeT();
    const frozen = await member(t, { status: 'frozen' });
    expect(await codeOf(frozen.as.mutation(api.profiles.updateProfile, { name: 'Karim Hossain' }))).toBe('ERR_FROZEN');
    const suspended = await member(t, { status: 'suspended' });
    expect(await codeOf(suspended.as.mutation(api.profiles.updateProfile, { phone: '01812345678' }))).toBe(
      'ERR_FORBIDDEN',
    );
    const stale = await member(t, { consentVersion: 'older-version' });
    expect(await codeOf(stale.as.mutation(api.profiles.updateProfile, { name: 'Karim Hossain' }))).toBe(
      'ERR_CONSENT_REQUIRED',
    );
    expect((await profileOf(t, frozen.profileId))?.name).toBe('Rahim Uddin');
    expect((await profileOf(t, suspended.profileId))?.phone).toBe('+8801712345678');
  });

  it('answers “not found” and changes nothing while the switch is off', async () => {
    const t = makeT();
    const { as, profileId } = await member(t, {}, false);
    expect(await codeOf(as.mutation(api.profiles.updateProfile, { name: 'Karim Hossain', phone: '01812345678' }))).toBe(
      'ERR_NOT_FOUND',
    );
    expect(await profileOf(t, profileId)).toMatchObject({
      name: 'Rahim Uddin',
      phone: '+8801712345678',
      phoneVerified: true,
    });
  });

  it('a new name, tidied as at onboarding, with its first name — the number stays verified', async () => {
    const t = makeT();
    const { as, profileId } = await member(t);
    expect(await as.mutation(api.profiles.updateProfile, { name: '  Karim   Hossain ' })).toBeNull();
    expect(await profileOf(t, profileId)).toMatchObject({
      name: 'Karim Hossain',
      firstName: 'Karim',
      phone: '+8801712345678',
      phoneVerified: true,
      phoneVerifiedVia: 'telegram',
    });
  });

  it('a wrong name or number names its field, and nothing changes', async () => {
    const t = makeT();
    const { as, profileId } = await member(t);
    expect(await errorOf(as.mutation(api.profiles.updateProfile, { name: ' ' }))).toMatchObject({
      code: 'ERR_VALIDATION',
      field: 'name',
      messageKey: 'validation.VAL-01.empty',
    });
    expect(
      await errorOf(as.mutation(api.profiles.updateProfile, { name: 'Karim Hossain', phone: '01212345678' })),
    ).toMatchObject({ code: 'ERR_VALIDATION', field: 'phone', messageKey: 'validation.VAL-03.invalid' });
    expect(await profileOf(t, profileId)).toMatchObject({ name: 'Rahim Uddin', phone: '+8801712345678' });
  });

  it('a new number is not verified until the person verifies it', async () => {
    const t = makeT();
    const { as, profileId } = await member(t, { phoneVerifiedVia: 'in_person', phoneVerifiedBy: undefined });
    await as.mutation(api.profiles.updateProfile, { phone: '01812345678' });
    const profile = await profileOf(t, profileId);
    expect(profile).toMatchObject({ phone: '+8801812345678', phoneVerified: false });
    expect(profile?.phoneVerifiedAt).toBeUndefined();
    expect(profile?.phoneVerifiedVia).toBeUndefined();
    expect(profile?.phoneVerifiedBy).toBeUndefined();
    const me = await as.query(api.profiles.me, {});
    expect(me.flags.phoneVerified).toBe(false);
    expect(me.profile?.phone).toBe('+8801812345678');
  });

  it('the same number written another way changes nothing', async () => {
    const t = makeT();
    const { as, profileId } = await member(t);
    for (const phone of ['01712345678', '০১৭১২৩৪৫৬৭৮', '+880 1712-345678']) {
      await as.mutation(api.profiles.updateProfile, { phone });
    }
    expect(await profileOf(t, profileId)).toMatchObject({
      phone: '+8801712345678',
      phoneVerified: true,
      phoneVerifiedVia: 'telegram',
    });
  });

  it('a donor with a new number gets no requests until it is verified', async () => {
    const { t, where } = await setupMatching();
    await setFeatures(t, { editProfile: true });
    const { as, userId } = await signIn(t, 'donor-edit@example.com');
    const { profileId, donorProfileId } = await donor(t, where, { authUserId: userId });
    expect((await t.run((ctx) => ctx.db.get(donorProfileId)))?.live).toBe(true);
    await as.mutation(api.profiles.updateProfile, { phone: '01812345678' });
    expect((await t.run((ctx) => ctx.db.get(donorProfileId)))?.live).toBe(false);
    expect((await profileOf(t, profileId))?.phoneVerified).toBe(false);
  });

  it('a volunteer on duty goes off duty and keeps the cases they took', async () => {
    const { t, where } = await setupMatching();
    await setFeatures(t, { editProfile: true });
    const { as, volunteerProfileId } = await approvedVolunteer(t, where, {
      volunteer: { onDuty: true, onDutySince: Date.now() - 1000, activeClaims: 1 },
    });

    await as.mutation(api.profiles.updateProfile, { phone: '01812345678' });
    const volunteer = await t.run((ctx) => ctx.db.get(volunteerProfileId));
    expect(volunteer).toMatchObject({ onDuty: false, activeClaims: 1 });
    expect(volunteer?.onDutySince).toBeUndefined();
    const events = await t.run((ctx) => ctx.db.query('events').collect());
    expect(events.filter((event) => event.name === 'volunteer_duty_changed').map((event) => event.props)).toEqual([
      { onDuty: false },
    ]);
    // Going back on duty needs the new number verified first.
    expect(await codeOf(as.mutation(api.volunteers.setOnDuty, { onDuty: true }))).toBe('ERR_PHONE_NOT_VERIFIED');
  });

  it('a volunteer off duty stays off duty, with no duty event', async () => {
    const { t, where } = await setupMatching();
    await setFeatures(t, { editProfile: true });
    const { as, volunteerProfileId } = await approvedVolunteer(t, where);
    await as.mutation(api.profiles.updateProfile, { phone: '01812345678' });
    expect((await t.run((ctx) => ctx.db.get(volunteerProfileId)))?.onDuty).toBe(false);
    const events = await t.run((ctx) => ctx.db.query('events').collect());
    expect(events.some((event) => event.name === 'volunteer_duty_changed')).toBe(false);
  });

  it('a code a volunteer already looked up for the old number no longer verifies', async () => {
    const { t, where } = await setupMatching();
    const { as, profileId } = await member(t, { phoneVerified: false, phoneVerifiedVia: undefined });
    const { as: volunteer } = await approvedVolunteer(t, where);
    const { code } = await as.mutation(api.phoneVerification.startInPerson, {});
    const { verificationId, phoneLast4 } = await volunteer.query(api.phoneVerification.lookupInPerson, { code });
    expect(phoneLast4).toBe('5678');

    await as.mutation(api.profiles.updateProfile, { phone: '01812349999' });
    expect(
      await codeOf(volunteer.mutation(api.phoneVerification.confirmInPerson, { verificationId, matches: true })),
    ).toBe('ERR_VERIFICATION_EXPIRED');
    expect(await profileOf(t, profileId)).toMatchObject({ phone: '+8801812349999', phoneVerified: false });
  });

  it('stops every verification still in progress, and leaves finished ones as they were', async () => {
    const t = makeT();
    const { as, profileId } = await member(t);
    const expiresAt = Date.now() + 5 * 60 * 1000;
    const row = (fields: Record<string, unknown>) =>
      t.run((ctx) =>
        ctx.db.insert('phoneVerifications', {
          profileId,
          method: 'telegram',
          token: `token-${Math.random()}`,
          expiresAt,
          status: 'pending',
          ...fields,
        }),
      );
    const pendingLink = await row({});
    const pendingCode = await row({ method: 'in_person', code: 'ABC234' });
    const useThisNumber = await row({ status: 'mismatch', verifiedPhone: '+8801912345678' });
    const notMatched = await row({ method: 'in_person', code: 'XYZ567', status: 'mismatch' });
    const verified = await row({ status: 'verified', verifiedPhone: '+8801712345678' });

    await as.mutation(api.profiles.updateProfile, { phone: '01812345678' });
    const statusOf = async (id: Id<'phoneVerifications'>) => (await t.run((ctx) => ctx.db.get(id)))?.status;
    expect(await statusOf(pendingLink)).toBe('expired');
    expect(await statusOf(pendingCode)).toBe('expired');
    expect(await statusOf(useThisNumber)).toBe('expired');
    expect(await statusOf(notMatched)).toBe('mismatch');
    expect(await statusOf(verified)).toBe('verified');
    // The old Telegram answer can no longer replace the number just typed.
    expect(await codeOf(as.mutation(api.phoneVerification.acceptMismatch, { verificationId: useThisNumber }))).toBe(
      'ERR_VERIFICATION_EXPIRED',
    );
  });

  it('a number another account has verified can be typed — the check comes with the verification', async () => {
    const t = makeT();
    await insertProfile(t, 'auth-other', { phone: '+8801812345678', phoneVerified: true });
    const { as, profileId } = await member(t);
    expect(await as.mutation(api.profiles.updateProfile, { phone: '01812345678' })).toBeNull();
    expect(await profileOf(t, profileId)).toMatchObject({ phone: '+8801812345678', phoneVerified: false });
  });

  it('writes no number into events or the audit log', async () => {
    const { t, where } = await setupMatching();
    await setFeatures(t, { editProfile: true });
    const { as } = await approvedVolunteer(t, where, { volunteer: { onDuty: true } });
    await as.mutation(api.profiles.updateProfile, { name: 'Nusrat Jahan', phone: '01812345678' });
    const written = JSON.stringify(
      await t.run(async (ctx) => [await ctx.db.query('events').collect(), await ctx.db.query('auditLog').collect()]),
    );
    expect(written).not.toContain('8801812345678');
    expect(written).not.toContain('01812345678');
  });
});
