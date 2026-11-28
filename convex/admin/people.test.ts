/**
 * `admin.people.*` (SCR-A04, SCR-A05; stories A05, A14; Q-043): admins only, the caller's world only, no phone
 * numbers except through `revealPhone` with a reason, an audit entry for every change, and the role rules.
 * Fake timers keep the push component from calling Expo.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { api, internal } from '../_generated/api';
import type { Id } from '../_generated/dataModel';
import { readAppError } from '../_lib/errors';
import { insertPlaces, insertProfile, makeT, signIn, type ProfileOverrides, type T } from '../test.setup';

const CONSENT = '2026-11-28-pilot';
const DAY = 24 * 60 * 60 * 1000;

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
  const { as, userId } = await signIn(t, `people${people}@example.com`);
  const profileId = await insertProfile(t, userId, {
    name: `Person Number${people}`,
    firstName: 'Person',
    phone: `+88018${String(people).padStart(8, '0')}`,
    phoneVerified: true,
    ...overrides,
  });
  return { as, profileId };
}

async function scene() {
  const t = makeT();
  const where = await insertPlaces(t);
  const superadmin = await person(t, { role: 'superadmin', name: 'Super Admin' });
  const admin = await person(t, { role: 'admin', name: 'Shapla Admin' });
  return { t, where, superadmin, admin };
}

async function applicant(t: T, where: { upazilaId: Id<'places'> }, overrides: ProfileOverrides = {}) {
  const p = await person(t, overrides);
  await p.as.mutation(api.volunteers.apply, {
    upazilaIds: [where.upazilaId],
    districtIds: [],
    motivation: 'I want families to find blood fast.',
    consentVersion: CONSENT,
  });
  const row = await t.run((ctx) =>
    ctx.db
      .query('volunteerProfiles')
      .withIndex('by_profile', (q) => q.eq('profileId', p.profileId))
      .unique(),
  );
  return { ...p, volunteerProfileId: row!._id };
}

const profileOf = (t: T, id: Id<'profiles'>) => t.run((ctx) => ctx.db.get(id));
const audits = (t: T, action: string) =>
  t.run(async (ctx) => (await ctx.db.query('auditLog').collect()).filter((a) => a.action === action));
const alerts = (t: T, template: string) =>
  t.run(async (ctx) => (await ctx.db.query('notifications').collect()).filter((n) => n.template === template));

async function addDonorProfile(t: T, profileId: Id<'profiles'>, where: Awaited<ReturnType<typeof insertPlaces>>) {
  return t.run((ctx) =>
    ctx.db.insert('donorProfiles', {
      profileId,
      bloodGroup: 'O+',
      gender: 'female',
      divisionId: where.divisionId,
      districtId: where.districtId,
      upazilaId: where.upazilaId,
      travelRange: 'district',
      neverDonated: true,
      plateletOptIn: false,
      availability: 'available',
      availabilityConfirmedAt: Date.now(),
      eligibleFrom: 0,
      eligibleFromPlatelets: 0,
      callMode: 'mutual',
      volunteersMayCall: false,
      verifiedRequestsOnly: false,
      alertCapPerDay: 3,
      quietStart: '00:00',
      quietEnd: '07:00',
      urgentOverride: true,
      hidden: false,
      live: true,
      selfCheckAt: Date.now(),
      healthConsentVersion: CONSENT,
      noShowAt: [],
      isDemo: false,
    }),
  );
}

describe('access', () => {
  it('admins only', async () => {
    const { t, where } = await scene();
    const target = await person(t);
    const volunteer = await person(t, { role: 'volunteer' });
    const app = await applicant(t, where);
    const calls = (as: typeof t) => [
      as.query(api.admin.people.applications, {}),
      as.query(api.admin.people.search, { text: 'Person' }),
      as.query(api.admin.people.get, { profileId: target.profileId }),
      as.mutation(api.admin.people.reviewVolunteer, {
        volunteerProfileId: app.volunteerProfileId,
        decision: 'approve',
      }),
      as.mutation(api.admin.people.setRole, {
        profileId: target.profileId,
        role: 'volunteer',
        reason: 'Trusted helper',
      }),
      as.mutation(api.admin.people.setStatus, {
        profileId: target.profileId,
        status: 'banned',
        reason: 'Fake requests',
      }),
      as.mutation(api.admin.people.revealPhone, { profileId: target.profileId, reason: 'Checking a report' }),
    ];
    for (const call of calls(t)) expect(await errorOf(call)).toBe('ERR_UNAUTHENTICATED');
    for (const call of calls(volunteer.as as unknown as typeof t)) expect(await errorOf(call)).toBe('ERR_FORBIDDEN');
    expect((await profileOf(t, target.profileId))?.status).toBe('active');
  });
});

describe('volunteer applications (SCR-A04)', () => {
  it('lists pending applications of this world, oldest first, without numbers', async () => {
    const { t, where, admin } = await scene();
    const first = await applicant(t, where, { name: 'Nusrat Jahan' });
    vi.advanceTimersByTime(60_000);
    await applicant(t, where, { name: 'Karim Ahmed', phoneVerified: true });
    await applicant(t, where, { isDemo: true, practiceId: 'P-03' });
    const list = await admin.as.query(api.admin.people.applications, {});
    expect(list.map((a) => a.name)).toEqual(['Nusrat Jahan', 'Karim Ahmed']);
    expect(list[0]).toMatchObject({
      profileId: first.profileId,
      phoneVerified: true,
      institution: null,
      motivation: 'I want families to find blood fast.',
    });
    expect(list[0]?.areas.map((a) => a.nameEn)).toEqual(['Kotwali']);
    expect(JSON.stringify(list)).not.toContain('+880');
  });

  it('approving makes a member a volunteer, tells them and is audited; it can happen only once', async () => {
    const { t, where, admin } = await scene();
    const app = await applicant(t, where);
    await admin.as.mutation(api.admin.people.reviewVolunteer, {
      volunteerProfileId: app.volunteerProfileId,
      decision: 'approve',
    });
    expect((await profileOf(t, app.profileId))?.role).toBe('volunteer');
    expect(await app.as.query(api.volunteers.getMine, {})).toMatchObject({ status: 'approved', onDuty: false });
    expect((await alerts(t, 'NTF-15')).map((n) => n.recipientId)).toEqual([app.profileId]);
    expect(await audits(t, 'volunteer_reviewed')).toMatchObject([
      { actorId: admin.profileId, targetId: app.profileId, meta: { decision: 'approve' } },
    ]);
    expect(await admin.as.query(api.admin.people.applications, {})).toEqual([]);
    expect(
      await errorOf(
        admin.as.mutation(api.admin.people.reviewVolunteer, {
          volunteerProfileId: app.volunteerProfileId,
          decision: 'reject',
          reason: 'Changed my mind',
        }),
      ),
    ).toBe('ERR_NOT_FOUND');
  });

  it('approval never lowers a role', async () => {
    const { t, where, superadmin } = await scene();
    const otherAdmin = await applicant(t, where, { role: 'admin' });
    await superadmin.as.mutation(api.admin.people.reviewVolunteer, {
      volunteerProfileId: otherAdmin.volunteerProfileId,
      decision: 'approve',
    });
    expect((await profileOf(t, otherAdmin.profileId))?.role).toBe('admin');
  });

  it('a rejection needs a reason, which the applicant sees', async () => {
    const { t, where, admin } = await scene();
    const app = await applicant(t, where);
    const reject = (reason?: string) =>
      admin.as.mutation(api.admin.people.reviewVolunteer, {
        volunteerProfileId: app.volunteerProfileId,
        decision: 'reject',
        ...(reason !== undefined ? { reason } : {}),
      });
    expect(await errorOf(reject())).toBe('validation.VAL-18.invalid');
    expect(await errorOf(reject('no'))).toBe('validation.VAL-18.invalid');
    await reject('  Please come to the campus training first  ');
    expect(await app.as.query(api.volunteers.getMine, {})).toMatchObject({
      status: 'rejected',
      reviewReason: 'Please come to the campus training first',
    });
    expect((await profileOf(t, app.profileId))?.role).toBe('member');
    expect(await audits(t, 'volunteer_reviewed')).toMatchObject([
      { reason: 'Please come to the campus training first', meta: { decision: 'reject' } },
    ]);
  });

  it('a practice application is not reviewed by a real admin', async () => {
    const { t, where, admin } = await scene();
    const app = await applicant(t, where, { isDemo: true, practiceId: 'P-04' });
    expect(
      await errorOf(
        admin.as.mutation(api.admin.people.reviewVolunteer, {
          volunteerProfileId: app.volunteerProfileId,
          decision: 'approve',
        }),
      ),
    ).toBe('ERR_NOT_FOUND');
  });
});

describe('in-person verification (SCR-V06)', () => {
  it('opens with the approval, not before; it closes when the role is taken away', async () => {
    const { t, where, admin } = await scene();
    type Who = Awaited<ReturnType<typeof person>>;
    const today = (who: Who) => errorOf(who.as.query(api.phoneVerification.inPersonToday, {}));
    const plain = await person(t);
    const app = await applicant(t, where);
    expect(await today(plain)).toBe('ERR_FORBIDDEN');
    expect(await today(app)).toBe('ERR_FORBIDDEN'); // applied, still pending

    await admin.as.mutation(api.admin.people.reviewVolunteer, {
      volunteerProfileId: app.volunteerProfileId,
      decision: 'approve',
    });
    expect(await today(app)).toBeNull();
    expect(await today(admin)).toBeNull();

    await admin.as.mutation(api.admin.people.setRole, {
      profileId: app.profileId,
      role: 'member',
      reason: 'Left the team',
    });
    expect(await today(app)).toBe('ERR_FORBIDDEN');
  });
});

describe('search and person (SCR-A04, SCR-A05)', () => {
  it('finds people by name or internal ID in this world, never by phone', async () => {
    const { t, where, admin } = await scene();
    const shirin = await person(t, { name: 'Shirin Akter', phone: '+8801811112222' });
    await addDonorProfile(t, shirin.profileId, where);
    await person(t, { name: 'Shirin Practice', isDemo: true, practiceId: 'P-05' });

    const byName = await admin.as.query(api.admin.people.search, { text: 'Shirin' });
    expect(byName).toEqual([
      expect.objectContaining({ profileId: shirin.profileId, role: 'member', status: 'active', bloodGroup: 'O+' }),
    ]);
    expect(JSON.stringify(byName)).not.toContain('+880');
    expect(await admin.as.query(api.admin.people.search, { text: shirin.profileId })).toHaveLength(1);
    expect(await admin.as.query(api.admin.people.search, { text: '01811112222' })).toEqual([]);
    expect(await admin.as.query(api.admin.people.search, { text: '   ' })).toEqual([]);
  });

  it('shows a person with age, activity and consents but no number or date of birth', async () => {
    const { t, where, admin, superadmin } = await scene();
    const target = await person(t, { name: 'Rafiq Islam', dateOfBirth: '2000-12-01' });
    await addDonorProfile(t, target.profileId, where);
    await t.run((ctx) =>
      ctx.db.insert('consents', {
        profileId: target.profileId,
        kind: 'terms_privacy',
        version: CONSENT,
        lang: 'en',
        acceptedAt: Date.now(),
      }),
    );
    const view = await admin.as.query(api.admin.people.get, { profileId: target.profileId });
    expect(view).toMatchObject({
      name: 'Rafiq Islam',
      age: 25,
      role: 'member',
      status: 'active',
      phoneVerified: true,
      donor: { bloodGroup: 'O+', availability: 'available', live: true },
      volunteer: null,
      counts: { requests: 0, responses: 0, reports: 0 },
      consents: [{ kind: 'terms_privacy', version: CONSENT }],
      can: { roles: ['member', 'volunteer'], status: true },
    });
    expect(JSON.stringify(view)).not.toContain('+880');
    expect(JSON.stringify(view)).not.toContain('2000-12-01');
    expect((await superadmin.as.query(api.admin.people.get, { profileId: target.profileId })).can.roles).toEqual([
      'member',
      'volunteer',
      'admin',
    ]);
    // An admin may look at another admin but not change them; nobody changes themselves.
    expect((await admin.as.query(api.admin.people.get, { profileId: superadmin.profileId })).can).toEqual({
      roles: [],
      reveal: true,
      status: false,
    });
    expect((await admin.as.query(api.admin.people.get, { profileId: admin.profileId })).can.roles).toEqual([]);
  });

  it('a practice person is not found from the real world', async () => {
    const { t, admin } = await scene();
    const practice = await person(t, { isDemo: true, practiceId: 'P-06' });
    expect(await errorOf(admin.as.query(api.admin.people.get, { profileId: practice.profileId }))).toBe(
      'ERR_NOT_FOUND',
    );
  });
});

describe('roles (SCR-A05)', () => {
  it('"Volunteer" needs an application and approves it; leaving the role revokes it and ends duty', async () => {
    const { t, where, admin } = await scene();
    const plain = await person(t);
    expect(
      await errorOf(
        admin.as.mutation(api.admin.people.setRole, {
          profileId: plain.profileId,
          role: 'volunteer',
          reason: 'Helps a lot',
        }),
      ),
    ).toBe('admin.needsApplication');

    const app = await applicant(t, where);
    await admin.as.mutation(api.admin.people.setRole, {
      profileId: app.profileId,
      role: 'volunteer',
      reason: 'Known from the blood drive',
    });
    expect((await profileOf(t, app.profileId))?.role).toBe('volunteer');
    expect(await app.as.query(api.volunteers.getMine, {})).toMatchObject({ status: 'approved' });

    await t.run((ctx) => ctx.db.patch(app.volunteerProfileId, { onDuty: true, onDutySince: Date.now() }));
    await admin.as.mutation(api.admin.people.setRole, {
      profileId: app.profileId,
      role: 'member',
      reason: 'Left the team',
    });
    expect((await profileOf(t, app.profileId))?.role).toBe('member');
    expect(await app.as.query(api.volunteers.getMine, {})).toMatchObject({ status: 'revoked', onDuty: false });
    expect((await audits(t, 'role_changed')).map((a) => a.meta)).toEqual([
      { from: 'member', to: 'volunteer' },
      { from: 'volunteer', to: 'member' },
    ]);
  });

  it('only a super-admin grants or changes admin; nobody changes themselves; a reason is required', async () => {
    const { t, admin, superadmin } = await scene();
    const target = await person(t);
    const setRole = (
      as: typeof admin.as,
      profileId: Id<'profiles'>,
      role: 'member' | 'admin',
      reason = 'Runs drives',
    ) => as.mutation(api.admin.people.setRole, { profileId, role, reason });
    expect(await errorOf(setRole(admin.as, target.profileId, 'admin'))).toBe('ERR_FORBIDDEN');
    expect(await errorOf(setRole(admin.as, admin.profileId, 'member'))).toBe('ERR_FORBIDDEN');
    expect(await errorOf(setRole(admin.as, superadmin.profileId, 'member'))).toBe('ERR_FORBIDDEN');
    expect(await errorOf(setRole(superadmin.as, target.profileId, 'admin', 'x'))).toBe('validation.VAL-18.invalid');

    await setRole(superadmin.as, target.profileId, 'admin');
    expect((await profileOf(t, target.profileId))?.role).toBe('admin');
    expect(await errorOf(setRole(admin.as, target.profileId, 'member'))).toBe('ERR_FORBIDDEN');
    await setRole(superadmin.as, admin.profileId, 'member');
    expect((await profileOf(t, admin.profileId))?.role).toBe('member');
  });
});

describe('status (SCR-A05)', () => {
  it('suspending ends duty, stops alerts, tells the person and is audited; restoring brings them back', async () => {
    const { t, where, admin } = await scene();
    const app = await applicant(t, where);
    await admin.as.mutation(api.admin.people.reviewVolunteer, {
      volunteerProfileId: app.volunteerProfileId,
      decision: 'approve',
    });
    await t.run((ctx) => ctx.db.patch(app.volunteerProfileId, { onDuty: true, onDutySince: Date.now() }));
    const donorId = await addDonorProfile(t, app.profileId, where);

    const until = Date.now() + 7 * DAY;
    await admin.as.mutation(api.admin.people.setStatus, {
      profileId: app.profileId,
      status: 'suspended',
      reason: 'Asked a family for money',
      until,
    });
    expect(await profileOf(t, app.profileId)).toMatchObject({
      status: 'suspended',
      statusReason: 'Asked a family for money',
      statusUntil: until,
    });
    expect((await t.run((ctx) => ctx.db.get(app.volunteerProfileId)))?.onDuty).toBe(false);
    expect((await t.run((ctx) => ctx.db.get(donorId)))?.live).toBe(false);
    expect((await alerts(t, 'NTF-14')).map((n) => n.recipientId)).toEqual([app.profileId]);

    await admin.as.mutation(api.admin.people.setStatus, {
      profileId: app.profileId,
      status: 'active',
      reason: 'Reviewed — it was a misunderstanding',
    });
    expect(await profileOf(t, app.profileId)).toMatchObject({ status: 'active' });
    expect((await profileOf(t, app.profileId))?.statusUntil).toBeUndefined();
    expect((await t.run((ctx) => ctx.db.get(donorId)))?.live).toBe(true);
    expect((await audits(t, 'status_changed')).map((a) => a.meta)).toEqual([
      { from: 'active', to: 'suspended' },
      { from: 'suspended', to: 'active' },
    ]);
    expect(await alerts(t, 'NTF-14')).toHaveLength(2);
  });

  it('a suspension ends by itself when its time has come (hourly), audited; a ban stays', async () => {
    const { t, where, admin } = await scene();
    const short = await person(t);
    const long = await person(t);
    const banned = await person(t);
    const donorId = await addDonorProfile(t, short.profileId, where);
    const suspend = (profileId: Id<'profiles'>, days: number) =>
      admin.as.mutation(api.admin.people.setStatus, {
        profileId,
        status: 'suspended',
        reason: 'Repeated fake requests',
        until: Date.now() + days * DAY,
      });
    const shortUntil = Date.now() + 3 * DAY;
    await suspend(short.profileId, 3);
    await suspend(long.profileId, 7);
    await admin.as.mutation(api.admin.people.setStatus, {
      profileId: banned.profileId,
      status: 'banned',
      reason: 'Repeated fake requests',
    });
    expect((await t.run((ctx) => ctx.db.get(donorId)))?.live).toBe(false);

    vi.setSystemTime(Date.now() + 2 * DAY);
    await t.mutation(internal.admin.people.endSuspensions, {});
    expect((await profileOf(t, short.profileId))?.status).toBe('suspended');

    vi.setSystemTime(shortUntil + 60 * 1000);
    await t.mutation(internal.admin.people.endSuspensions, {});
    const back = await profileOf(t, short.profileId);
    expect(back).toMatchObject({ status: 'active' });
    expect(back?.statusUntil).toBeUndefined();
    expect(back?.statusReason).toBeUndefined();
    expect((await t.run((ctx) => ctx.db.get(donorId)))?.live).toBe(true);
    expect((await profileOf(t, long.profileId))?.status).toBe('suspended');
    expect((await profileOf(t, banned.profileId))?.status).toBe('banned');
    const ended = (await audits(t, 'status_changed')).filter((a) => a.actorRole === 'system');
    expect(ended).toMatchObject([
      { targetId: short.profileId, meta: { from: 'suspended', to: 'active', until: shortUntil } },
    ]);
  });

  it('refuses a suspension without a valid end, another admin, oneself and a deletion in progress', async () => {
    const { t, admin, superadmin } = await scene();
    const target = await person(t);
    const leaving = await person(t, { status: 'deletion_pending' });
    const set = (profileId: Id<'profiles'>, status: 'suspended' | 'banned', until?: number) =>
      admin.as.mutation(api.admin.people.setStatus, {
        profileId,
        status,
        reason: 'Repeated fake requests',
        ...(until !== undefined ? { until } : {}),
      });
    expect(await errorOf(set(target.profileId, 'suspended'))).toBe('admin.suspendFor');
    expect(await errorOf(set(target.profileId, 'suspended', Date.now() + 45 * DAY))).toBe('admin.suspendFor');
    expect(await errorOf(set(superadmin.profileId, 'banned'))).toBe('ERR_FORBIDDEN');
    expect(await errorOf(set(admin.profileId, 'banned'))).toBe('ERR_FORBIDDEN');
    expect(await errorOf(set(leaving.profileId, 'banned'))).toBe('ERR_FORBIDDEN');
    await set(target.profileId, 'banned');
    expect((await profileOf(t, target.profileId))?.status).toBe('banned');
  });
});

describe('reveal number (A14)', () => {
  it('needs a reason; every reveal is its own record and audit entry', async () => {
    const { t, where, admin } = await scene();
    const target = await person(t, { phone: '+8801899990000' });
    await addDonorProfile(t, target.profileId, where);
    const reveal = (reason: string) =>
      admin.as.mutation(api.admin.people.revealPhone, { profileId: target.profileId, reason });

    expect(await errorOf(reveal('why'))).toBe('validation.VAL-18.invalid');
    expect(await reveal('Checking a money report')).toEqual({ phone: '+8801899990000' });
    expect(await reveal('Calling about the second report')).toEqual({ phone: '+8801899990000' });

    const rows = await t.run((ctx) =>
      ctx.db
        .query('contactReveals')
        .withIndex('by_subject', (q) => q.eq('subjectId', target.profileId))
        .collect(),
    );
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      viewerId: admin.profileId,
      subjectRole: 'donor',
      reason: 'admin_reveal',
      reasonText: 'Checking a money report',
      isDemo: false,
    });
    expect(rows[0]?.requestId).toBeUndefined();
    expect(await audits(t, 'admin_phone_revealed')).toMatchObject([
      { actorId: admin.profileId, targetId: target.profileId, reason: 'Checking a money report' },
      { reason: 'Calling about the second report', meta: { requestId: null, subjectRole: 'donor' } },
    ]);
  });

  it('a person who is neither donor nor volunteer is a member; past S-24 a day the admin is flagged', async () => {
    const { t, admin } = await scene();
    const target = await person(t);
    for (let i = 0; i < 21; i += 1) {
      await admin.as.mutation(api.admin.people.revealPhone, {
        profileId: target.profileId,
        reason: `Check number ${i}`,
      });
    }
    const roles = await t.run(async (ctx) =>
      (await ctx.db.query('contactReveals').collect()).map((r) => r.subjectRole),
    );
    expect(new Set(roles)).toEqual(new Set(['member']));
    const flags = await t.run((ctx) => ctx.db.query('moderationItems').collect());
    expect(flags).toMatchObject([{ kind: 'reveal_volume', subjectId: admin.profileId }]);
  });

  it('not while the person is deleting their account: the number stopped showing (Q-049, Q-051)', async () => {
    const { t, admin } = await scene();
    const leaving = await person(t, { status: 'deletion_pending' });
    expect((await admin.as.query(api.admin.people.get, { profileId: leaving.profileId })).can.reveal).toBe(false);
    expect(
      await errorOf(
        admin.as.mutation(api.admin.people.revealPhone, {
          profileId: leaving.profileId,
          reason: 'Checking a report about this person',
        }),
      ),
    ).toBe('ERR_FORBIDDEN');
    expect(await t.run((ctx) => ctx.db.query('contactReveals').collect())).toEqual([]);
  });

  it('never across worlds', async () => {
    const { t, admin } = await scene();
    const practice = await person(t, { isDemo: true, practiceId: 'P-07' });
    expect(
      await errorOf(
        admin.as.mutation(api.admin.people.revealPhone, { profileId: practice.profileId, reason: 'Checking' }),
      ),
    ).toBe('ERR_NOT_FOUND');
  });
});
