/**
 * `admin.ai.*` (specs SCR-A07, §6.4; PRD F-902, §6.3; story A04; Q-066): admins only; today's calls, failures and
 * last error per feature; each model's use of its free limit against the cut-off; a real admin switches a feature
 * off at once (audited) and intake stops calling AI; the practice area only looks; the log stays in its world.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { api, internal } from '../_generated/api';
import type { Id } from '../_generated/dataModel';
import { readAppError } from '../_lib/errors';
import { defaultSettings } from '../rules/settings';
import { insertProfile, makeT, signIn, type T } from '../test.setup';

const HOUR = 60 * 60 * 1000;
// Sun 29 Nov 2026, 12:00 UTC = 04:00 in Los Angeles: the quota day began at 08:00 UTC.
const NOW = Date.UTC(2026, 10, 29, 12, 0);
const DAY_START = Date.UTC(2026, 10, 29, 8, 0);
const PHONE = /(?:\+?88)?01[3-9]\d{8}/;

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

let people = 0;
async function person(t: T, role: 'member' | 'admin', isDemo = false) {
  people += 1;
  const { as, userId } = await signIn(t, `ai${people}@example.com`);
  return { as, profileId: await insertProfile(t, userId, { role, isDemo }) };
}

type Call = { ok: boolean; errorKind?: string; isDemo?: boolean; input?: string; profileId?: Id<'profiles'> };
const call = (t: T, c: Call) =>
  t.run((ctx) =>
    ctx.db.insert('aiCalls', {
      feature: 'intake',
      model: 'gemini-3.5-flash-lite',
      ok: c.ok,
      ...(c.errorKind ? { errorKind: c.errorKind } : {}),
      inputRedacted: c.input ?? 'B+ 2 bags at [HOSPITAL] tonight',
      output: '{"bloodGroup":"B+"}',
      latencyMs: 900,
      isDemo: c.isDemo ?? false,
      ...(c.profileId ? { profileId: c.profileId } : {}),
    }),
  );

describe('admin.ai — access', () => {
  it('admins only', async () => {
    const t = makeT();
    const member = await person(t, 'member');
    expect(await codeOf(t.query(api.admin.ai.status, {}))).toBe('ERR_UNAUTHENTICATED');
    expect(await codeOf(member.as.query(api.admin.ai.status, {}))).toBe('ERR_FORBIDDEN');
    expect(await codeOf(member.as.query(api.admin.ai.log, { paginationOpts: { numItems: 10, cursor: null } }))).toBe(
      'ERR_FORBIDDEN',
    );
    expect(await codeOf(member.as.mutation(api.admin.ai.setFeature, { feature: 'intake', enabled: false }))).toBe(
      'ERR_FORBIDDEN',
    );
  });
});

describe('SCR-A07 status', () => {
  it('calls and failures since the quota reset, the last error, each model against its limit', async () => {
    // Written in time order: convex-test never moves a creation time backwards.
    const t = makeT();
    vi.setSystemTime(DAY_START - HOUR); // yesterday in Los Angeles
    await call(t, { ok: false, errorKind: 'timeout' });
    vi.setSystemTime(NOW - HOUR);
    await call(t, { ok: true });
    await call(t, { ok: true, isDemo: true });
    await call(t, { ok: false, errorKind: 'quota' });
    vi.setSystemTime(NOW);
    const admin = await person(t, 'admin');
    await t.run(async (ctx) => {
      await ctx.db.insert('aiQuota', { day: '2026-11-29', model: 'gemini-3.5-flash-lite', count: 410 });
      await ctx.db.insert('aiQuota', { day: '2026-11-28', model: 'gemini-3.5-flash', count: 20 });
    });

    const status = await admin.as.query(api.admin.ai.status, {});
    expect(status).toEqual({
      canChange: true,
      features: [
        {
          feature: 'intake',
          enabled: true,
          callsToday: 3,
          failuresToday: 1,
          lastError: { kind: 'quota', at: expect.any(Number) },
        },
      ],
      lite: { model: 'gemini-3.5-flash-lite', used: 410, limit: 500, state: 'over' },
      flash: { model: 'gemini-3.5-flash', used: 0, limit: 20, state: 'under' },
      fallbackPct: 80,
      resetsAt: Date.UTC(2026, 10, 30, 8, 0),
      logDays: 30,
    });
  });

  it('a practice admin sees the same status but cannot switch', async () => {
    const t = makeT();
    const practice = await person(t, 'admin', true);
    expect((await practice.as.query(api.admin.ai.status, {})).canChange).toBe(false);
    expect(await codeOf(practice.as.mutation(api.admin.ai.setFeature, { feature: 'intake', enabled: false }))).toBe(
      'ERR_FORBIDDEN',
    );
    expect(await t.run((ctx) => ctx.db.query('settings').collect())).toEqual([]);
  });

  it('lists the weekly summary only while `weeklySummary` is on (Q-092)', async () => {
    const t = makeT();
    const admin = await person(t, 'admin');
    const listed = async () => (await admin.as.query(api.admin.ai.status, {})).features.map((f) => f.feature);
    expect(await listed()).toEqual(['intake']);
    await t.run((ctx) =>
      ctx.db.insert('settings', { key: 'features', value: { ...defaultSettings().features, weeklySummary: true } }),
    );
    expect(await listed()).toEqual(['intake', 'summary']);
  });

  it('lists the assistant only while `assistant` is on, with its AI off at first (Q-101)', async () => {
    const t = makeT();
    const admin = await person(t, 'admin');
    await t.run((ctx) =>
      ctx.db.insert('settings', { key: 'features', value: { ...defaultSettings().features, assistant: true } }),
    );
    const assistant = async () =>
      (await admin.as.query(api.admin.ai.status, {})).features.find((f) => f.feature === 'assistant');
    expect(await assistant()).toMatchObject({ enabled: false, callsToday: 0, lastError: null });
    await admin.as.mutation(api.admin.ai.setFeature, { feature: 'assistant', enabled: true });
    expect(await assistant()).toMatchObject({ enabled: true });
  });
});

describe('SCR-A07 switch', () => {
  it('off at once for everyone: intake stops calling AI; audited once', async () => {
    const t = makeT();
    const admin = await person(t, 'admin');
    await admin.as.mutation(api.admin.ai.setFeature, { feature: 'intake', enabled: false });
    await admin.as.mutation(api.admin.ai.setFeature, { feature: 'intake', enabled: false });

    const row = await t.run((ctx) =>
      ctx.db
        .query('settings')
        .withIndex('by_key', (q) => q.eq('key', 'ai.features'))
        .unique(),
    );
    expect(row).toMatchObject({
      value: { intake: false, duplicate: true, assistant: false, appeal: true, summary: true },
      updatedBy: admin.profileId,
    });
    expect((await t.query(internal.ai.usage.intakeContext, { isDemo: false })).enabled).toBe(false);
    expect((await admin.as.query(api.admin.ai.status, {})).features[0]?.enabled).toBe(false);

    const audits = await t.run((ctx) => ctx.db.query('auditLog').collect());
    expect(audits).toMatchObject([
      {
        actorId: admin.profileId,
        action: 'ai_feature_changed',
        targetType: 'setting',
        targetId: 'ai.features',
        isDemo: false,
        meta: { feature: 'intake', enabled: false },
      },
    ]);

    await admin.as.mutation(api.admin.ai.setFeature, { feature: 'intake', enabled: true });
    expect((await t.query(internal.ai.usage.intakeContext, { isDemo: false })).enabled).toBe(true);
    expect(await t.run((ctx) => ctx.db.query('auditLog').collect())).toHaveLength(2);
  });
});

describe('SCR-A07 AI log', () => {
  it('its own world, newest first, texts cut to 200 characters, nobody named', async () => {
    const t = makeT();
    const admin = await person(t, 'admin');
    const practice = await person(t, 'admin', true);
    const member = await person(t, 'member');
    await call(t, { ok: true, input: 'x'.repeat(500), profileId: member.profileId });
    vi.advanceTimersByTime(1000);
    await call(t, { ok: false, errorKind: 'timeout', profileId: member.profileId });
    await call(t, { ok: true, isDemo: true, input: 'practice text' });

    const real = await admin.as.query(api.admin.ai.log, { paginationOpts: { numItems: 10, cursor: null } });
    expect(real.page.map((r) => [r.ok, r.errorKind])).toEqual([
      [false, 'timeout'],
      [true, null],
    ]);
    expect(real.page[1]?.input).toHaveLength(200);
    expect(Object.keys(real.page[0]!)).not.toContain('profileId');
    expect(JSON.stringify(real)).not.toContain(member.profileId);
    expect(JSON.stringify(real)).not.toMatch(PHONE);

    const mine = await practice.as.query(api.admin.ai.log, { paginationOpts: { numItems: 10, cursor: null } });
    expect(mine.page.map((r) => r.input)).toEqual(['practice text']);
  });
});
