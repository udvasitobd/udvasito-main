/**
 * `admin.audit.list` (specs SCR-A06, §6.4; PRD F-804; story A03; Q-065): admins only; each world sees only its own
 * rows; filters by actor, action and date; 50 to a page, newest first; names the actor and the target; read-only.
 * And the one-off backfill that gives older rows their world.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { api, internal } from '../_generated/api';
import type { Id } from '../_generated/dataModel';
import { writeAudit } from '../_lib/audit';
import { readAppError } from '../_lib/errors';
import { insertProfile, makeT, signIn, type T } from '../test.setup';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const PHONE = /(?:\+?88)?01[3-9]\d{8}/;
const page = (numItems = 50, cursor: string | null = null) => ({ numItems, cursor });

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(Date.UTC(2026, 10, 29, 4, 0));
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
async function person(t: T, overrides: Parameters<typeof insertProfile>[2] = {}) {
  people += 1;
  const { as, userId } = await signIn(t, `audit${people}@example.com`);
  const profileId = await insertProfile(t, userId, { name: `Person ${people}`, ...overrides });
  return { as, profileId };
}

/** A real admin and member, a practice admin and member; each admin bans and restores their own member. */
async function scene() {
  const t = makeT();
  const admin = await person(t, { role: 'admin', name: 'Tania Admin' });
  const member = await person(t, { name: 'Rahim Uddin' });
  const practiceAdmin = await person(t, { role: 'admin', name: 'Practice Admin', isDemo: true });
  const practiceMember = await person(t, { name: 'Practice Member', isDemo: true });
  await admin.as.mutation(api.admin.people.setStatus, {
    profileId: member.profileId,
    status: 'banned',
    reason: 'Asked for money',
  });
  vi.advanceTimersByTime(HOUR);
  await admin.as.mutation(api.admin.people.setStatus, {
    profileId: member.profileId,
    status: 'active',
    reason: 'Reviewed again',
  });
  await practiceAdmin.as.mutation(api.admin.people.setStatus, {
    profileId: practiceMember.profileId,
    status: 'banned',
    reason: 'Trying the panel',
  });
  return { t, admin, member, practiceAdmin, practiceMember };
}

describe('admin.audit.list — access', () => {
  it('admins only', async () => {
    const { t, member } = await scene();
    expect(await codeOf(t.query(api.admin.audit.list, { paginationOpts: page() }))).toBe('ERR_UNAUTHENTICATED');
    expect(await codeOf(member.as.query(api.admin.audit.list, { paginationOpts: page() }))).toBe('ERR_FORBIDDEN');
  });

  it('each world sees only its own rows; a person of the other world is not found', async () => {
    const { t, admin, member, practiceAdmin, practiceMember } = await scene();
    const real = await admin.as.query(api.admin.audit.list, { paginationOpts: page() });
    expect(real.page.map((r) => r.reason)).toEqual(['Reviewed again', 'Asked for money']);
    const practice = await practiceAdmin.as.query(api.admin.audit.list, { paginationOpts: page() });
    expect(practice.page.map((r) => r.reason)).toEqual(['Trying the panel']);

    const rows = await t.run((ctx) => ctx.db.query('auditLog').collect());
    expect(rows.map((r) => [r.reason, r.isDemo])).toEqual([
      ['Asked for money', false],
      ['Reviewed again', false],
      ['Trying the panel', true],
    ]);
    const across = (as: typeof admin.as, actorId: Id<'profiles'>) =>
      codeOf(as.query(api.admin.audit.list, { actorId, paginationOpts: page() }));
    expect(await across(admin.as, practiceAdmin.profileId)).toBe('ERR_NOT_FOUND');
    expect(await across(practiceAdmin.as, member.profileId)).toBe('ERR_NOT_FOUND');
    expect(await across(admin.as, practiceMember.profileId)).toBe('ERR_NOT_FOUND');
  });
});

describe('SCR-A06 rows', () => {
  it('names the actor and role, the person acted on, the change and the reason; never a number', async () => {
    const { admin, member } = await scene();
    const { page: rows } = await admin.as.query(api.admin.audit.list, { paginationOpts: page() });
    expect(rows[1]).toMatchObject({
      action: 'status_changed',
      actor: { profileId: admin.profileId, name: 'Tania Admin' },
      actorRole: 'admin',
      target: { type: 'person', profileId: member.profileId, name: 'Rahim Uddin' },
      change: { from: 'active', to: 'banned' },
      reason: 'Asked for money',
    });
    expect(rows[0]!.at - rows[1]!.at).toBeGreaterThan(HOUR - 1000);
    expect(JSON.stringify(rows)).not.toMatch(PHONE);
  });

  it('the system as actor; a setting; a deleted person', async () => {
    const { t, admin } = await scene();
    const gone = await person(t);
    await t.run(async (ctx) => {
      await writeAudit(ctx, {
        actor: 'system',
        isDemo: false,
        action: 'deletion_completed',
        targetType: 'profile',
        targetId: gone.profileId,
      });
      await ctx.db.delete(gone.profileId);
      await writeAudit(ctx, {
        actor: 'system',
        isDemo: false,
        action: 'setting_changed',
        targetType: 'setting',
        targetId: 'wave1Radius',
        reason: 'Pilot feedback',
      });
    });
    const { page: rows } = await admin.as.query(api.admin.audit.list, { paginationOpts: page(2) });
    expect(rows).toMatchObject([
      { action: 'setting_changed', actor: null, actorRole: 'system', target: { type: 'setting', key: 'wave1Radius' } },
      { action: 'deletion_completed', actor: null, target: { type: 'person', profileId: gone.profileId, name: null } },
    ]);
  });
});

describe('SCR-A06 filters and pages', () => {
  it('by action, by actor, by both, by date range', async () => {
    const { t, admin, member } = await scene();
    const start = Date.now();
    vi.advanceTimersByTime(2 * DAY);
    const other = await person(t, { role: 'superadmin', name: 'Boss' });
    await other.as.mutation(api.admin.people.setRole, {
      profileId: member.profileId,
      role: 'admin',
      reason: 'Helps at the hospital',
    });
    const list = (args: Record<string, unknown>) =>
      admin.as.query(api.admin.audit.list, { paginationOpts: page(), ...args });

    expect((await list({ action: 'role_changed' })).page.map((r) => r.reason)).toEqual(['Helps at the hospital']);
    expect((await list({ actorId: admin.profileId })).page.map((r) => r.reason)).toEqual([
      'Reviewed again',
      'Asked for money',
    ]);
    expect((await list({ actorId: admin.profileId, action: 'role_changed' })).page).toEqual([]);
    expect((await list({ actorId: other.profileId, action: 'role_changed' })).page).toHaveLength(1);
    expect((await list({ to: start + 1 })).page.map((r) => r.reason)).toEqual(['Reviewed again', 'Asked for money']);
    expect((await list({ from: start + DAY })).page.map((r) => r.reason)).toEqual(['Helps at the hospital']);
    expect((await list({ from: start - 2 * HOUR, to: start - HOUR / 2 })).page.map((r) => r.reason)).toEqual([
      'Asked for money',
    ]);
    expect((await list({ action: 'status_changed', from: start + DAY })).page).toEqual([]);
    expect((await list({ actorId: admin.profileId, from: start + DAY })).page).toEqual([]);
  });

  it('50 to a page, newest first, then the rest', async () => {
    const t = makeT();
    const admin = await person(t, { role: 'admin' });
    await t.run(async (ctx) => {
      for (let i = 0; i < 60; i += 1) {
        await writeAudit(ctx, {
          actor: { profileId: admin.profileId, role: 'admin' },
          isDemo: false,
          action: 'admin_phone_revealed',
          targetType: 'profile',
          targetId: admin.profileId,
          reason: `Row ${i}`,
        });
      }
    });
    const first = await admin.as.query(api.admin.audit.list, { paginationOpts: page() });
    expect(first.page).toHaveLength(50);
    expect(first.page[0]?.reason).toBe('Row 59');
    expect(first.isDone).toBe(false);
    const second = await admin.as.query(api.admin.audit.list, { paginationOpts: page(50, first.continueCursor) });
    expect(second.page.map((r) => r.reason)).toEqual([...Array(10).keys()].map((i) => `Row ${9 - i}`));
  });
});

describe('migrations.auditWorld (Q-065)', () => {
  it('gives older rows their world: the actor’s, else the target’s; operators and settings are real', async () => {
    const t = makeT();
    const admin = await person(t, { role: 'admin' });
    const practice = await person(t, { isDemo: true });
    const ids = await t.run(async (ctx) => {
      const row = (fields: { actorId?: Id<'profiles'>; action: string; targetType: string; targetId: string }) =>
        ctx.db.insert('auditLog', { actorRole: fields.actorId ? 'member' : 'system', ...fields });
      return [
        await row({
          actorId: practice.profileId,
          action: 'consent_accepted',
          targetType: 'profile',
          targetId: practice.profileId,
        }),
        await row({
          actorId: admin.profileId,
          action: 'role_changed',
          targetType: 'profile',
          targetId: admin.profileId,
        }),
        await row({ action: 'account_frozen_auto', targetType: 'profile', targetId: practice.profileId }),
        await row({ action: 'demo_account_created', targetType: 'profile', targetId: practice.profileId }),
        await row({ action: 'setting_changed', targetType: 'setting', targetId: 'wave1Radius' }),
        await row({ action: 'deletion_completed', targetType: 'profile', targetId: 'gone' }),
      ];
    });
    expect(await t.mutation(internal.migrations.auditWorld, {})).toEqual({ updated: 6, done: true });
    const rows = await t.run((ctx) => Promise.all(ids.map((id) => ctx.db.get(id))));
    expect(rows.map((r) => r?.isDemo)).toEqual([true, false, true, false, false, false]);
    expect(await t.mutation(internal.migrations.auditWorld, {})).toEqual({ updated: 0, done: true });
  });

  it('works in batches and schedules the next one', async () => {
    const t = makeT();
    await t.run(async (ctx) => {
      for (let i = 0; i < 201; i += 1) {
        await ctx.db.insert('auditLog', {
          actorRole: 'system',
          action: 'setting_changed',
          targetType: 'setting',
          targetId: 'k',
        });
      }
    });
    expect(await t.mutation(internal.migrations.auditWorld, {})).toEqual({ updated: 200, done: false });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    const left = await t.run((ctx) =>
      ctx.db
        .query('auditLog')
        .withIndex('by_world', (q) => q.eq('isDemo', undefined))
        .collect(),
    );
    expect(left).toEqual([]);
  });
});
