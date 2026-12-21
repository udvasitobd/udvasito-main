/**
 * Practice area controls (specs SCR-A09, §6.4; PRD F-912; ADRs D-R4; Q-059–Q-061, Q-068): practice accounts made
 * by a real super-admin with a PIN shown once (stored only as Better Auth's hash), a new PIN, removal, the switch
 * (off signs every practice account out), the practice hospital, and "Reset practice data".
 */
import { verifyPassword } from 'better-auth/crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { api, components, internal } from '../_generated/api';
import type { Id } from '../_generated/dataModel';
import { readAppError } from '../_lib/errors';
import { donor, insertProfile, postRequest, setupMatching, signIn, type MatchPlaces, type T } from '../test.setup';

const NOW = Date.UTC(2026, 10, 30, 6, 0);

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

async function messageKeyOf(promise: Promise<unknown>): Promise<string | null> {
  try {
    await promise;
    return null;
  } catch (error) {
    return readAppError(error)?.messageKey ?? null;
  }
}

let people = 0;
async function person(t: T, role: 'member' | 'admin' | 'superadmin', isDemo = false) {
  people += 1;
  const { as, userId } = await signIn(t, `demo${people}@example.com`);
  return { as, userId, profileId: await insertProfile(t, userId, { role, isDemo }) };
}

async function setup() {
  const { t, where } = await setupMatching();
  await t.run((ctx) => ctx.db.insert('settings', { key: 'pilotDistrictIds', value: [where.districtId] }));
  const boss = await person(t, 'superadmin');
  return { t, where, boss };
}

const findOne = (t: T, model: 'user' | 'account' | 'session', field: string, value: string) =>
  t.run(
    async (ctx) =>
      (await ctx.runQuery(components.betterAuth.adapter.findOne, { model, where: [{ field, value }] })) as Record<
        string,
        unknown
      > | null,
  );

const sessionsOf = (t: T, userId: string) =>
  t.run(async (ctx) => {
    const page = (await ctx.runQuery(components.betterAuth.adapter.findMany, {
      model: 'session',
      where: [{ field: 'userId', value: userId }],
      paginationOpts: { numItems: 50, cursor: null },
    })) as { page: unknown[] };
    return page.page.length;
  });

async function passwordOf(t: T, practiceId: string): Promise<string> {
  const row = await t.run((ctx) =>
    ctx.db
      .query('practiceAccounts')
      .withIndex('by_practiceId', (q) => q.eq('practiceId', practiceId))
      .unique(),
  );
  const account = await findOne(t, 'account', 'userId', row?.authUserId ?? '');
  return String(account?.password ?? '');
}

const auditActions = (t: T) =>
  t.run(async (ctx) => (await ctx.db.query('auditLog').collect()).map((r) => `${r.action} ${r.targetId}`));

/** A session for a practice account, as if its phone had signed in with the PIN. */
async function practiceSession(t: T, practiceId: string) {
  const row = await t.run((ctx) =>
    ctx.db
      .query('practiceAccounts')
      .withIndex('by_practiceId', (q) => q.eq('practiceId', practiceId))
      .unique(),
  );
  const userId = row?.authUserId ?? '';
  await t.run((ctx) =>
    ctx.runMutation(components.betterAuth.adapter.create, {
      input: {
        model: 'session',
        data: {
          userId,
          token: `token-${practiceId}-${Date.now()}`,
          expiresAt: NOW + 86_400_000,
          createdAt: NOW,
          updatedAt: NOW,
        },
      },
    }),
  );
  return userId;
}

describe('admin.demo access', () => {
  it('is for admins; accounts and the hospital for super-admins; never for a practice account', async () => {
    const { t, where } = await setup();
    const member = await person(t, 'member');
    const admin = await person(t, 'admin');
    const practiceAdmin = await person(t, 'admin', true);

    expect(await codeOf(t.query(api.admin.demo.status, {}))).toBe('ERR_UNAUTHENTICATED');
    expect(await codeOf(member.as.query(api.admin.demo.status, {}))).toBe('ERR_FORBIDDEN');
    expect(await codeOf(member.as.mutation(api.admin.demo.setEnabled, { enabled: false }))).toBe('ERR_FORBIDDEN');
    expect(await codeOf(member.as.mutation(api.admin.demo.reset, {}))).toBe('ERR_FORBIDDEN');

    const args = { name: 'Rafi Ahmed', role: 'member' as const };
    expect(await codeOf(admin.as.action(api.admin.demo.createAccount, args))).toBe('ERR_FORBIDDEN');
    expect(await codeOf(admin.as.action(api.admin.demo.newPin, { practiceId: 'P-01' }))).toBe('ERR_FORBIDDEN');
    expect(await codeOf(admin.as.mutation(api.admin.demo.removeAccount, { practiceId: 'P-01' }))).toBe('ERR_FORBIDDEN');
    expect(
      await codeOf(
        admin.as.mutation(api.admin.demo.placeHospital, { upazilaId: where.upazilaId, lat: 22.36, lng: 91.82 }),
      ),
    ).toBe('ERR_FORBIDDEN');

    expect(await codeOf(practiceAdmin.as.mutation(api.admin.demo.setEnabled, { enabled: false }))).toBe(
      'ERR_DEMO_ISOLATION',
    );
    expect(await codeOf(practiceAdmin.as.mutation(api.admin.demo.reset, {}))).toBe('ERR_DEMO_ISOLATION');
    const status = await practiceAdmin.as.query(api.admin.demo.status, {});
    expect(status).toMatchObject({ canChange: false, canManage: false });

    expect(await admin.as.query(api.admin.demo.status, {})).toMatchObject({ canChange: true, canManage: false });
  });
});

describe('admin.demo.createAccount', () => {
  it('makes the sign-in with a 6-digit PIN kept only as a hash, the account row, the hospital and an audit row', async () => {
    const { t, where, boss } = await setup();
    const first = await boss.as.action(api.admin.demo.createAccount, {
      name: 'Rafi Ahmed',
      role: 'volunteer',
      donorGroup: 'O+',
    });
    expect(first.practiceId).toBe('P-01');
    expect(first.pin).toMatch(/^\d{6}$/);

    const user = await findOne(t, 'user', 'email', 'p-01@practice.udvasito.invalid');
    expect(user).not.toBeNull();
    const hash = await passwordOf(t, 'P-01');
    expect(hash).not.toContain(first.pin);
    expect(await verifyPassword({ hash, password: first.pin })).toBe(true);

    const rows = await t.run((ctx) => ctx.db.query('practiceAccounts').collect());
    expect(rows).toEqual([
      expect.objectContaining({ practiceId: 'P-01', name: 'Rafi Ahmed', role: 'volunteer', donorGroup: 'O+' }),
    ]);
    // No profile yet: it is made at that phone's first onboarding, with that phone's real number.
    expect(await t.run((ctx) => ctx.db.query('profiles').collect())).toHaveLength(1);

    const hospital = (await boss.as.query(api.admin.demo.status, {})).hospital;
    expect(hospital).toMatchObject({ nameEn: 'UDVASITO Practice Hospital', upazilaId: where.upazilaId });
    expect(await auditActions(t)).toContain('demo_account_created P-01');

    const second = await boss.as.action(api.admin.demo.createAccount, { name: 'Nusrat Jahan', role: 'member' });
    expect(second.practiceId).toBe('P-02');
    expect(second.pin).toMatch(/^\d{6}$/);
    // One practice hospital, however many accounts.
    const hospitals = await t.run((ctx) => ctx.db.query('hospitals').collect());
    expect(hospitals.filter((h) => h.isDemo)).toHaveLength(1);
  });

  it('stops at practiceAccountsMax and checks the name (VAL-01)', async () => {
    const { t, boss } = await setup();
    await t.run((ctx) => ctx.db.insert('settings', { key: 'practiceAccountsMax', value: 1 }));
    expect(await messageKeyOf(boss.as.action(api.admin.demo.createAccount, { name: 'R', role: 'member' }))).toBe(
      'validation.VAL-01.short',
    );
    await boss.as.action(api.admin.demo.createAccount, { name: 'Rafi Ahmed', role: 'member' });
    const full = boss.as.action(api.admin.demo.createAccount, { name: 'Nusrat Jahan', role: 'member' });
    expect(await messageKeyOf(full)).toBe('admin.demoFull');
  });

  it('a practice super-admin cannot make one', async () => {
    const { t } = await setup();
    const practiceBoss = await person(t, 'superadmin', true);
    expect(
      await codeOf(practiceBoss.as.action(api.admin.demo.createAccount, { name: 'Rafi Ahmed', role: 'member' })),
    ).toBe('ERR_DEMO_ISOLATION');
  });
});

describe('admin.demo.status', () => {
  it('shows each account with its phone status and donor group, never a number', async () => {
    const { t, boss } = await setup();
    await boss.as.action(api.admin.demo.createAccount, { name: 'Rafi Ahmed', role: 'member', donorGroup: 'A+' });
    await boss.as.action(api.admin.demo.createAccount, { name: 'Nusrat Jahan', role: 'member' });

    let status = await boss.as.query(api.admin.demo.status, {});
    expect(status).toMatchObject({ enabled: true, canChange: true, canManage: true, max: 10 });
    expect(status.accounts.map((a) => [a.practiceId, a.phone, a.donorGroup, a.lastUsedAt])).toEqual([
      ['P-01', 'not_signed_in', 'A+', null],
      ['P-02', 'not_signed_in', null, null],
    ]);

    // P-02's phone onboards with its real number and checks it.
    const row = await t.run((ctx) =>
      ctx.db
        .query('practiceAccounts')
        .withIndex('by_practiceId', (q) => q.eq('practiceId', 'P-02'))
        .unique(),
    );
    await insertProfile(t, row?.authUserId ?? '', {
      isDemo: true,
      practiceId: 'P-02',
      phoneVerified: true,
      lastActiveAt: NOW,
    });
    status = await boss.as.query(api.admin.demo.status, {});
    expect(status.accounts[1]).toMatchObject({ phone: 'verified', lastUsedAt: NOW });
    expect(JSON.stringify(status)).not.toMatch(/01[3-9]\d{8}/);
  });
});

describe('admin.demo.newPin', () => {
  it('replaces the PIN, signs the account out everywhere and audits', async () => {
    const { t, boss } = await setup();
    const { pin } = await boss.as.action(api.admin.demo.createAccount, { name: 'Rafi Ahmed', role: 'member' });
    const userId = await practiceSession(t, 'P-01');
    expect(await sessionsOf(t, userId)).toBe(1);

    const next = await boss.as.action(api.admin.demo.newPin, { practiceId: 'P-01' });
    expect(next.practiceId).toBe('P-01');
    const hash = await passwordOf(t, 'P-01');
    expect(await verifyPassword({ hash, password: next.pin })).toBe(true);
    if (next.pin !== pin) expect(await verifyPassword({ hash, password: pin })).toBe(false);
    expect(await sessionsOf(t, userId)).toBe(0);
    expect(await auditActions(t)).toContain('demo_pin_reset P-01');

    expect(await codeOf(boss.as.action(api.admin.demo.newPin, { practiceId: 'P-09' }))).toBe('ERR_NOT_FOUND');
  });
});

describe('admin.demo.removeAccount', () => {
  it('deletes the sign-in, the practice profile with its real number, and the row', async () => {
    const { t, boss } = await setup();
    await boss.as.action(api.admin.demo.createAccount, { name: 'Rafi Ahmed', role: 'member' });
    const userId = await practiceSession(t, 'P-01');
    const profileId = await insertProfile(t, userId, { isDemo: true, practiceId: 'P-01' });

    await boss.as.mutation(api.admin.demo.removeAccount, { practiceId: 'P-01' });
    expect(await t.run((ctx) => ctx.db.get(profileId))).toBeNull();
    expect(await findOne(t, 'user', '_id', userId)).toBeNull();
    expect(await sessionsOf(t, userId)).toBe(0);
    expect(await t.run((ctx) => ctx.db.query('practiceAccounts').collect())).toEqual([]);
    expect(await auditActions(t)).toContain('demo_account_removed P-01');
    // The ID is free again.
    expect(
      (await boss.as.action(api.admin.demo.createAccount, { name: 'Nusrat Jahan', role: 'member' })).practiceId,
    ).toBe('P-01');
  });

  it('removes an account that never signed in', async () => {
    const { t, boss } = await setup();
    await boss.as.action(api.admin.demo.createAccount, { name: 'Rafi Ahmed', role: 'member' });
    await boss.as.mutation(api.admin.demo.removeAccount, { practiceId: 'P-01' });
    expect(await findOne(t, 'user', 'email', 'p-01@practice.udvasito.invalid')).toBeNull();
    expect(await codeOf(boss.as.mutation(api.admin.demo.removeAccount, { practiceId: 'P-01' }))).toBe('ERR_NOT_FOUND');
  });
});

describe('admin.demo.setEnabled', () => {
  it('off signs every practice account out; on makes the practice hospital; both audited', async () => {
    const { t } = await setupMatching();
    const boss = await person(t, 'superadmin');
    await boss.as.action(api.admin.demo.createAccount, { name: 'Rafi Ahmed', role: 'member' });
    const userId = await practiceSession(t, 'P-01');
    // Places are loaded but no pilot district yet: no hospital can be placed.
    expect((await boss.as.query(api.admin.demo.status, {})).hospital).toBeNull();

    await boss.as.mutation(api.admin.demo.setEnabled, { enabled: false });
    expect(await sessionsOf(t, userId)).toBe(0);
    expect(await t.query(api.public.appConfig, {})).toMatchObject({ practiceAreaEnabled: false });

    const district = await t.run(async (ctx) =>
      (await ctx.db.query('places').collect()).find((p) => p.code === '2015'),
    );
    await t.run((ctx) => ctx.db.insert('settings', { key: 'pilotDistrictIds', value: [district?._id] }));
    await boss.as.mutation(api.admin.demo.setEnabled, { enabled: true });
    const status = await boss.as.query(api.admin.demo.status, {});
    expect(status.enabled).toBe(true);
    // The pilot district's first city thana by code: Kotwali (201541) before Panchlaish (201557).
    expect(status.hospital).toMatchObject({ placeEn: 'Kotwali' });
    expect((await auditActions(t)).filter((a) => a === 'setting_changed demoAreaEnabled')).toHaveLength(2);
  });
});

describe('admin.demo.placeHospital', () => {
  it('moves the practice hospital to the venue inside the pilot district', async () => {
    const { t, where, boss } = await setup();
    await boss.as.mutation(api.admin.demo.placeHospital, { upazilaId: where.panchlaish, lat: 22.3671, lng: 91.8312 });
    const status = await boss.as.query(api.admin.demo.status, {});
    expect(status.hospital).toMatchObject({ placeEn: 'Panchlaish', lat: 22.3671, lng: 91.8312 });
    expect(await auditActions(t)).toEqual(expect.arrayContaining([expect.stringMatching(/^demo_hospital_placed /)]));

    expect(
      await messageKeyOf(
        boss.as.mutation(api.admin.demo.placeHospital, { upazilaId: where.panchlaish, lat: 28.61, lng: 77.2 }),
      ),
    ).toBe('admin.demoPointInvalid');
    expect(
      await messageKeyOf(
        boss.as.mutation(api.admin.demo.placeHospital, { upazilaId: where.otherDistrict, lat: 22.36, lng: 91.82 }),
      ),
    ).toBe('admin.demoThanaInvalid');
  });
});

describe("the practice hospital's short names (Q-100)", () => {
  it('an older practice hospital without them gets them at the next change, and stays one hospital', async () => {
    const { t, boss } = await setup();
    await boss.as.mutation(api.admin.demo.setEnabled, { enabled: true });
    const all = () =>
      t.run((ctx) =>
        ctx.db
          .query('hospitals')
          .withIndex('by_district', (q) => q.eq('isDemo', true))
          .collect(),
      );
    const [made] = await all();
    expect(made?.aliases).toContain('অনুশীলন হাসপাতাল');
    await t.run((ctx) => ctx.db.patch(made!._id, { aliases: [], searchText: 'udvasito practice hospital' }));

    await boss.as.mutation(api.admin.demo.setEnabled, { enabled: true });
    const after = await all();
    expect(after).toHaveLength(1);
    expect(after[0]).toMatchObject({ _id: made!._id, aliases: made!.aliases, searchText: made!.searchText });
  });
});

describe('admin.demo.reset', () => {
  async function practiceData(t: T, where: MatchPlaces, isDemo: boolean) {
    const { requestId } = await postRequest(t, where, {}, { isDemo });
    const helper = await donor(t, where, { isDemo, profile: { isDemo } });
    const { donorProfileId } = helper;
    await t.run(async (ctx) => {
      await ctx.db.insert('responses', {
        requestId,
        donorProfileId,
        donorId: helper.profileId,
        wave: 1,
        state: 'notified',
        notifiedAt: NOW,
        callMode: 'mutual',
        isDemo,
      });
      await ctx.db.insert('notifications', {
        recipientId: helper.profileId,
        template: 'NTF-01',
        requestId,
        channel: 'expo',
        status: 'sent',
        isDemo,
      });
      await ctx.db.insert('contactReveals', {
        requestId,
        viewerId: helper.profileId,
        subjectId: helper.profileId,
        subjectRole: 'requester',
        reason: 'confirmed_slot',
        expiresAt: NOW + 86_400_000,
        isDemo,
      });
      const item = await ctx.db.insert('moderationItems', {
        type: 'report',
        kind: 'fake',
        requestId,
        severity: 'medium',
        status: 'open',
        isDemo,
      });
      await ctx.db.insert('reports', {
        reporterId: helper.profileId,
        subjectId: helper.profileId,
        requestId,
        reason: 'fake',
        moderationItemId: item,
        isDemo,
      });
      await ctx.db.insert('events', { name: 'request_created', isDemo, props: {} });
    });
    return requestId;
  }

  const counts = (t: T) =>
    t.run(async (ctx) => {
      const tables = [
        'requests',
        'responses',
        'notifications',
        'contactReveals',
        'moderationItems',
        'reports',
        'events',
      ] as const;
      const out: Record<string, [number, number]> = {};
      for (const table of tables) {
        const rows = (await ctx.db.query(table).collect()) as { isDemo: boolean }[];
        out[table] = [rows.filter((r) => r.isDemo).length, rows.filter((r) => !r.isDemo).length];
      }
      return out;
    });

  it('deletes practice requests and everything on them, practice moderation and events; keeps real data', async () => {
    const { t, where, boss } = await setup();
    await boss.as.action(api.admin.demo.createAccount, { name: 'Rafi Ahmed', role: 'member' });
    const practiceRequest = await practiceData(t, where, true);
    await practiceData(t, where, false);
    const before = await counts(t);
    expect(before.requests?.[0]).toBeGreaterThan(0);
    expect(before.responses?.[0]).toBeGreaterThan(0);

    await boss.as.mutation(api.admin.demo.reset, {});
    expect(await auditActions(t)).toContain('demo_reset practice');
    const resetRow = await t.run(async (ctx) =>
      (await ctx.db.query('auditLog').collect()).find((row) => row.action === 'demo_reset'),
    );
    expect(resetRow?.isDemo).toBe(false); // every real admin sees it in SCR-A06
    // The scheduled batches, run one after another until nothing practice is left.
    while ((await t.mutation(internal.admin.demo.resetBatch, {})) === 'more');

    const after = await counts(t);
    for (const table of Object.keys(after)) {
      expect(after[table]?.[0], table).toBe(0);
      expect(after[table]?.[1], table).toBe(before[table]?.[1]);
    }
    expect(await t.run((ctx) => ctx.db.get(practiceRequest as Id<'requests'>))).toBeNull();
    // Accounts and the practice hospital stay.
    const status = await boss.as.query(api.admin.demo.status, {});
    expect(status.accounts).toHaveLength(1);
    expect(status.hospital).not.toBeNull();
  });
});
