/**
 * Practice sign-in (D-R4, specs `/api/auth/*`, Q-059–Q-060): the server hook's checks (area on, known account, 5
 * wrong PINs per ID → 15-minute lock), the real Better Auth route through HTTP, the auth wrappers treating a practice
 * account as signed out while the area is off, practice onboarding (server-set `isDemo` / `practiceId`, no S-25), the
 * donor group pre-selection and the practice volunteer approved at once.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { api, components, internal } from './_generated/api';
import { readAppError } from './_lib/errors';
import { createAuth } from './auth';
import { practiceEmail } from './rules/practice';
import { insertProfile, makeT, setupMatching, signIn, type T } from './test.setup';

const NOW = Date.UTC(2026, 10, 30, 6, 0);
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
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

const setArea = (t: T, enabled: boolean) =>
  t.run(async (ctx) => {
    const row = await ctx.db
      .query('settings')
      .withIndex('by_key', (q) => q.eq('key', 'demoAreaEnabled'))
      .unique();
    if (row) await ctx.db.patch(row._id, { value: enabled });
    else await ctx.db.insert('settings', { key: 'demoAreaEnabled', value: enabled });
  });

/** A real super-admin makes a practice account; returns its ID, PIN and a client signed in as it. */
async function practiceAccount(t: T, role: 'member' | 'volunteer' = 'member', donorGroup?: 'O+' | 'B-') {
  const boss = await signIn(t, `boss-${Math.random()}@example.com`);
  await insertProfile(t, boss.userId, { role: 'superadmin' });
  const made = await boss.as.action(api.admin.demo.createAccount, {
    name: 'Judge',
    role,
    ...(donorGroup ? { donorGroup } : {}),
  });
  const row = await t.run((ctx) =>
    ctx.db
      .query('practiceAccounts')
      .withIndex('by_practiceId', (q) => q.eq('practiceId', made.practiceId))
      .unique(),
  );
  const authUserId = row!.authUserId;
  // A live session, as the practice sign-in would open.
  const sessionId = await t.run(async (ctx) => {
    const session = (await ctx.runMutation(components.betterAuth.adapter.create, {
      input: {
        model: 'session',
        data: {
          userId: authUserId,
          token: `token-${made.practiceId}`,
          expiresAt: NOW + DAY,
          createdAt: NOW,
          updatedAt: NOW,
        },
      },
    })) as { _id: string };
    return String(session._id);
  });
  return { ...made, authUserId, as: t.withIdentity({ subject: authUserId, sessionId }) };
}

const onboarding = {
  name: 'Nusrat Jahan',
  dateOfBirth: '1998-02-03',
  phone: '01712345678',
  language: 'bn' as const,
  consentVersion: '2026-11-28-pilot',
  consentAcceptedAt: NOW,
};

describe('practice.signInCheck / wrongPin', () => {
  it('accepts an existing practice account only while the area is on', async () => {
    const t = makeT();
    const { practiceId } = await practiceAccount(t);
    expect(await t.query(internal.practice.signInCheck, { practiceId })).toBe('ok');
    expect(await t.query(internal.practice.signInCheck, { practiceId: 'P-42' })).toBe('refused');
    await setArea(t, false);
    expect(await t.query(internal.practice.signInCheck, { practiceId })).toBe('refused');
  });

  it('locks an ID after 5 wrong PINs for 15 minutes, and only that ID', async () => {
    const t = makeT();
    const first = await practiceAccount(t);
    const second = await practiceAccount(t);
    for (let i = 0; i < 4; i += 1) await t.mutation(internal.practice.wrongPin, { practiceId: first.practiceId });
    expect(await t.query(internal.practice.signInCheck, { practiceId: first.practiceId })).toBe('ok');
    await t.mutation(internal.practice.wrongPin, { practiceId: first.practiceId });
    expect(await t.query(internal.practice.signInCheck, { practiceId: first.practiceId })).toBe('locked');
    expect(await t.query(internal.practice.signInCheck, { practiceId: second.practiceId })).toBe('ok');
    vi.setSystemTime(NOW + 15 * MINUTE - 1); // the full 15 minutes from the 5th wrong PIN
    expect(await t.query(internal.practice.signInCheck, { practiceId: first.practiceId })).toBe('locked');
    vi.setSystemTime(NOW + 15 * MINUTE + 1);
    expect(await t.query(internal.practice.signInCheck, { practiceId: first.practiceId })).toBe('ok');
  });
});

describe('POST /api/auth/sign-in/email (D-R4 hook)', () => {
  const signInOverHttp = (t: T, email: string, password: string) =>
    t.fetch('/api/auth/sign-in/email', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: 'https://udvasito.com' },
      body: JSON.stringify({ email, password }),
    });
  const codeFrom = async (response: Response) => ((await response.json()) as { code?: string }).code;

  it('signs a practice account in with its PIN; wrong PINs lock the ID; other addresses are refused', async () => {
    const t = makeT();
    const { practiceId, pin } = await practiceAccount(t);
    const email = practiceEmail(practiceId);
    const wrong = pin === '000000' ? '111111' : '000000';

    const ok = await signInOverHttp(t, email, pin);
    expect(ok.status).toBe(200);

    for (let i = 0; i < 5; i += 1) {
      const response = await signInOverHttp(t, email, wrong);
      expect(response.status).toBe(401);
      expect(await codeFrom(response)).toBe('INVALID_EMAIL_OR_PASSWORD');
    }
    const locked = await signInOverHttp(t, email, pin);
    expect(locked.status).toBe(429);
    expect(await codeFrom(locked)).toBe('PRACTICE_LOCKED');

    // A real address never signs in with a password outside staging tests (P-10), even one that has a password.
    await t.run(async (ctx) => {
      const auth = await createAuth(ctx).$context;
      const user = await auth.internalAdapter.createUser(
        { email: 'someone@example.com', name: 'Someone', emailVerified: true },
        { method: 'admin' },
      );
      await auth.internalAdapter.linkAccount({
        userId: user.id,
        providerId: 'credential',
        accountId: user.id,
        password: await auth.password.hash('long-enough-password'),
      });
    });
    const other = await signInOverHttp(t, 'someone@example.com', 'long-enough-password');
    expect(other.status).toBe(401);
    // Sign-up is off.
    const signUp = await t.fetch('/api/auth/sign-up/email', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: 'https://udvasito.com' },
      body: JSON.stringify({ email: 'new@example.com', password: 'long-enough-password', name: 'New' }),
    });
    expect(signUp.ok).toBe(false);
  });

  it('refuses the right PIN while the practice area is off', async () => {
    const t = makeT();
    const { practiceId, pin } = await practiceAccount(t);
    await setArea(t, false);
    const response = await signInOverHttp(t, practiceEmail(practiceId), pin);
    expect(response.status).toBe(401);
  });
});

describe('practice accounts in the app', () => {
  it('counts as signed out while the area is off, before and after onboarding', async () => {
    const t = makeT();
    const { as } = await practiceAccount(t);
    const before = await as.query(api.profiles.me, {});
    expect(before.flags).toMatchObject({ needsOnboarding: true, isDemo: true });

    await setArea(t, false);
    expect(await codeOf(as.query(api.profiles.me, {}))).toBe('ERR_UNAUTHENTICATED');
    expect(await codeOf(as.mutation(api.profiles.completeOnboarding, onboarding))).toBe('ERR_UNAUTHENTICATED');

    await setArea(t, true);
    await as.mutation(api.profiles.completeOnboarding, onboarding);
    await setArea(t, false);
    expect(await codeOf(as.query(api.profiles.me, {}))).toBe('ERR_UNAUTHENTICATED');
  });

  it('onboards as a practice profile set by the server, outside the S-25 sign-up limit', async () => {
    const t = makeT();
    await t.run((ctx) => ctx.db.insert('settings', { key: 'signupsPerDevicePerHour', value: 1 }));
    const first = await practiceAccount(t, 'member', 'O+');
    const second = await practiceAccount(t);
    await first.as.mutation(api.profiles.completeOnboarding, onboarding);
    await second.as.mutation(api.profiles.completeOnboarding, onboarding);

    const me = await first.as.query(api.profiles.me, {});
    expect(me.profile).toMatchObject({ isDemo: true, practiceId: first.practiceId, practiceDonorGroup: 'O+' });
    const audits = await t.run((ctx) =>
      ctx.db
        .query('auditLog')
        .withIndex('by_action', (q) => q.eq('action', 'consent_accepted'))
        .collect(),
    );
    expect(audits.map((row) => row.isDemo)).toEqual([true, true]);

    // A real person's onboarding is not practice, and keeps S-25.
    const real = await signIn(t, 'real@example.com');
    await real.as.mutation(api.profiles.completeOnboarding, onboarding);
    const mine = await real.as.query(api.profiles.me, {});
    expect(mine.profile).toMatchObject({ isDemo: false, practiceId: null, practiceDonorGroup: null });
  });

  it('never keeps or counts a campus drive code for a practice account (Q-078)', async () => {
    const t = makeT();
    const driveId = await t.run((ctx) =>
      ctx.db.insert('campaigns', { code: 'CU-SCI', name: 'Science faculty', active: true, signups: 0 }),
    );
    const { as } = await practiceAccount(t);
    await as.mutation(api.profiles.completeOnboarding, { ...onboarding, campaignCode: 'CU-SCI' });
    const me = await as.query(api.profiles.me, {});
    const profile = await t.run((ctx) => ctx.db.get(me.profile!._id));
    expect(profile?.campaignCode).toBeUndefined();
    expect((await t.run((ctx) => ctx.db.get(driveId)))?.signups).toBe(0);
  });

  it('approves a practice volunteer at once, without alerting the admins', async () => {
    const { t, where } = await setupMatching();
    const admin = await signIn(t, 'admin@example.com');
    await insertProfile(t, admin.userId, { role: 'admin', isDemo: true });
    const { as } = await practiceAccount(t, 'volunteer');
    await as.mutation(api.profiles.completeOnboarding, onboarding);
    const me = await as.query(api.profiles.me, {});
    await t.run((ctx) => ctx.db.patch(me.profile!._id, { phoneVerified: true }));

    await as.mutation(api.volunteers.apply, {
      upazilaIds: [where.upazilaId],
      districtIds: [],
      motivation: 'I want to help families find blood fast.',
      consentVersion: '2026-11-28-pilot',
    });

    const after = await as.query(api.profiles.me, {});
    expect(after.profile?.role).toBe('volunteer');
    expect(after.volunteer?.status).toBe('approved');
    expect(after.flags.isVolunteer).toBe(true);
    const review = await t.run((ctx) =>
      ctx.db
        .query('auditLog')
        .withIndex('by_action', (q) => q.eq('action', 'volunteer_reviewed'))
        .unique(),
    );
    expect(review).toMatchObject({ actorRole: 'system', isDemo: true, reason: 'practice account' });
    const alerts = await t.run((ctx) => ctx.db.query('notifications').collect());
    expect(alerts.filter((row) => row.template === 'NTF-17')).toEqual([]);
  });

  it('keeps a practice member application pending for review', async () => {
    const { t, where } = await setupMatching();
    const { as } = await practiceAccount(t, 'member');
    await as.mutation(api.profiles.completeOnboarding, onboarding);
    const me = await as.query(api.profiles.me, {});
    await t.run((ctx) => ctx.db.patch(me.profile!._id, { phoneVerified: true }));
    await as.mutation(api.volunteers.apply, {
      upazilaIds: [where.upazilaId],
      districtIds: [],
      motivation: 'I want to help families find blood fast.',
      consentVersion: '2026-11-28-pilot',
    });
    expect((await as.query(api.profiles.me, {})).volunteer?.status).toBe('pending');
  });
});
