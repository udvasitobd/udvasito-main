/**
 * Free-tier usage (specs SCR-A08, §6.4, §6.6; PRD F-911; story A13; Q-067): the nightly count of the day that just
 * ended (pushes, blood requests, stored files, the events table so far); `admin.usage.get` for admins only, each
 * service against its free limit with the S-30 statuses; the monthly EAS Update entry by a real admin, audited.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { api, internal } from '../_generated/api';
import { readAppError } from '../_lib/errors';
import { insertProfile, makeT, postRequest, setupMatching, signIn, type T } from '../test.setup';

const HOUR = 60 * 60 * 1000;
// 03:00 Asia/Dhaka on Mon 30 Nov 2026 (21:00 UTC the day before): the nightly run counts 29 Nov.
const NIGHT = Date.UTC(2026, 10, 29, 21, 0);
// 29 Nov, 10:00 in Dhaka.
const DAY_29 = Date.UTC(2026, 10, 29, 4, 0);
const PHONE = /(?:\+?88)?01[3-9]\d{8}/;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(DAY_29);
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
  const { as, userId } = await signIn(t, `usage${people}@example.com`);
  return { as, profileId: await insertProfile(t, userId, { role, isDemo }) };
}

const event = (t: T, name: string, isDemo = false) =>
  t.run((ctx) => ctx.db.insert('events', { name, isDemo, props: { group: 'B+' } }));

const counters = (t: T) =>
  t.run(async (ctx) =>
    (await ctx.db.query('usageCounters').collect()).map((r) => `${r.service}.${r.metric} ${r.day} ${r.value}`).sort(),
  );

describe('usage.measure (nightly, 03:00 Asia/Dhaka)', () => {
  it('counts the day that just ended: pushes by channel, failures, requests posted, stored files', async () => {
    // Written in time order: convex-test never moves a creation time backwards.
    vi.setSystemTime(DAY_29 - 12 * HOUR); // 28 Nov in Dhaka: not counted
    const { t, where } = await setupMatching();
    const member = await person(t, 'member');
    await t.run((ctx) =>
      ctx.db.insert('notifications', {
        recipientId: member.profileId,
        template: 'NTF-01',
        channel: 'expo',
        status: 'sent',
        isDemo: false,
      }),
    );
    vi.setSystemTime(DAY_29);
    await postRequest(t, where);
    await postRequest(t, where, {}, { isDemo: true });
    await t.run(async (ctx) => {
      const sent = { recipientId: member.profileId, template: 'NTF-01', status: 'sent' as const, isDemo: false };
      await ctx.db.insert('notifications', { ...sent, channel: 'expo' });
      await ctx.db.insert('notifications', { ...sent, channel: 'expo', isDemo: true });
      await ctx.db.insert('notifications', { ...sent, channel: 'webpush' });
      await ctx.db.insert('notifications', { ...sent, channel: 'inapp' });
      await ctx.db.insert('notifications', { ...sent, channel: 'webpush', status: 'failed', failure: 'gone' });
      await ctx.storage.store(new Blob(['x'.repeat(1500)]));
      await ctx.storage.store(new Blob(['y'.repeat(500)]));
    });

    vi.setSystemTime(NIGHT);
    expect(await t.mutation(internal.usage.measure, {})).toEqual({ day: '2026-11-29' });
    const rows = await counters(t);
    // Posting may send alerts of its own: count what 29 Nov (Dhaka) really holds.
    const pushes = await t.run(async (ctx) =>
      (await ctx.db.query('notifications').collect()).filter((p) => p._creationTime >= DAY_29 - 4 * HOUR),
    );
    const sent = (channel: string) => pushes.filter((p) => p.channel === channel && p.status === 'sent').length;
    expect(rows).toEqual(
      expect.arrayContaining([
        `push.expo_sent 2026-11-29 ${sent('expo')}`,
        `push.webpush_sent 2026-11-29 ${sent('webpush')}`,
        `push.failed 2026-11-29 1`,
        'requests.posted 2026-11-29 2',
        'convex_files.bytes 2026-11-29 2000',
      ]),
    );
    expect(sent('expo')).toBeGreaterThanOrEqual(2);
    expect(sent('webpush')).toBeGreaterThanOrEqual(1);

    // A repeated run replaces the day's counts instead of adding rows.
    await t.mutation(internal.usage.measure, {});
    expect((await counters(t)).filter((r) => r.startsWith('push.') || r.startsWith('requests.'))).toHaveLength(4);
  });

  it('the events table: from the first event, one day per run, carried forward; nothing personal stored', async () => {
    const t = makeT();
    vi.setSystemTime(Date.UTC(2026, 10, 26, 4, 0)); // 26 Nov
    await event(t, 'request_published');
    await event(t, 'donor_profile_live', true);
    vi.setSystemTime(Date.UTC(2026, 10, 28, 4, 0)); // 28 Nov (27 Nov had nothing)
    await event(t, 'request_published');
    vi.setSystemTime(DAY_29 + HOUR); // 29 Nov
    await event(t, 'request_published');
    vi.setSystemTime(NIGHT + 2 * HOUR); // 30 Nov, 05:00: today's events wait for tomorrow
    await event(t, 'request_published');

    await t.mutation(internal.usage.measure, {});
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    const rows = (await counters(t)).filter((r) => r.startsWith('convex_storage.events_rows'));
    expect(rows).toEqual([
      'convex_storage.events_rows 2026-11-26 2',
      'convex_storage.events_rows 2026-11-27 2',
      'convex_storage.events_rows 2026-11-28 3',
      'convex_storage.events_rows 2026-11-29 4',
    ]);
    const bytes = await t.run(async (ctx) =>
      (await ctx.db.query('usageCounters').collect()).filter((r) => r.metric === 'events_bytes').map((r) => r.value),
    );
    expect(bytes).toHaveLength(4);
    expect(bytes[0]).toBeGreaterThan(100);
    expect(bytes[3]).toBeGreaterThan(bytes[2]!);

    // Already counted up to yesterday: the next run reads nothing.
    expect(await t.mutation(internal.usage.countEvents, {})).toEqual({ day: null, done: true });
  });

  it('no events yet: nothing to count', async () => {
    const t = makeT();
    expect(await t.mutation(internal.usage.countEvents, {})).toEqual({ day: null, done: true });
    expect(await counters(t)).toEqual([]);
  });
});

describe('admin.usage — access', () => {
  it('admins only; only a real admin enters a count', async () => {
    const t = makeT();
    const member = await person(t, 'member');
    const practice = await person(t, 'admin', true);
    expect(await codeOf(t.query(api.admin.usage.get, {}))).toBe('ERR_UNAUTHENTICATED');
    expect(await codeOf(member.as.query(api.admin.usage.get, {}))).toBe('ERR_FORBIDDEN');
    expect(await codeOf(member.as.mutation(api.admin.usage.setEasUpdateUsers, { users: 10 }))).toBe('ERR_FORBIDDEN');
    expect((await practice.as.query(api.admin.usage.get, {})).canChange).toBe(false);
    expect(await codeOf(practice.as.mutation(api.admin.usage.setEasUpdateUsers, { users: 10 }))).toBe('ERR_FORBIDDEN');
    expect(await counters(t)).toEqual([]);
  });
});

describe('SCR-A08 rows', () => {
  it('before any count: Gemini live, the rest a link to the provider; nothing degraded', async () => {
    const t = makeT();
    const admin = await person(t, 'admin');
    const usage = await admin.as.query(api.admin.usage.get, {});
    expect(usage).toMatchObject({ canChange: true, warnPct: 70, criticalPct: 90, month: '2026-11' });
    expect(usage.rows.map((r) => r.service)).toEqual([
      'convexCalls',
      'convexStorage',
      'convexFiles',
      'convexIo',
      'geminiLite',
      'geminiFlash',
      'push',
      'easBuild',
      'easUpdate',
      'cloudflare',
      'sentry',
    ]);
    for (const row of usage.rows) expect(row.link).toMatch(/^https:\/\/[a-z.]+$/);
    expect(usage.rows.filter((r) => r.meter).map((r) => r.service)).toEqual(['geminiLite', 'geminiFlash']);
    // Before the first count each measured service still shows its free limit (settings `usage.limits`).
    expect(usage.rows.map((r) => [r.service, r.limit])).toEqual([
      ['convexCalls', null],
      ['convexStorage', 500_000_000],
      ['convexFiles', 1_000_000_000],
      ['convexIo', null],
      ['geminiLite', 500],
      ['geminiFlash', 20],
      ['push', null],
      ['easBuild', null],
      ['easUpdate', 1000],
      ['cloudflare', null],
      ['sentry', null],
    ]);
    expect(usage.rows[4]).toMatchObject({
      meter: { used: 0, limit: 500, pct: 0, status: 'ok' },
      detail: { kind: 'model', model: 'gemini-3.5-flash-lite' },
    });
    expect(usage.degraded).toEqual({ aiOff: [], aiState: 'under', fallbackPct: 80 });
  });

  it('measured rows against the free limits with S-30 statuses; degraded AI', async () => {
    const t = makeT();
    const admin = await person(t, 'admin');
    await t.run(async (ctx) => {
      const put = (service: string, metric: string, day: string, value: number) =>
        ctx.db.insert('usageCounters', { service, metric, day, value });
      await put('requests', 'posted', '2026-11-28', 31);
      await put('convex_storage', 'events_rows', '2026-11-27', 900);
      await put('convex_storage', 'events_bytes', '2026-11-27', 300_000_000);
      await put('convex_storage', 'events_rows', '2026-11-28', 1000);
      await put('convex_storage', 'events_bytes', '2026-11-28', 360_000_000);
      await put('convex_files', 'bytes', '2026-11-28', 950_000_000);
      await put('push', 'expo_sent', '2026-11-28', 120);
      await put('push', 'webpush_sent', '2026-11-28', 40);
      await put('push', 'failed', '2026-11-28', 3);
      await put('eas_update', 'users', '2026-10', 400);
      await ctx.db.insert('aiQuota', { day: '2026-11-28', model: 'gemini-3.5-flash-lite', count: 450 });
      await ctx.db.insert('settings', {
        key: 'ai.features',
        value: { intake: false, duplicate: true, assistant: true, appeal: true, summary: true },
      });
    });
    const { rows, degraded } = await admin.as.query(api.admin.usage.get, {});
    const row = (service: string) => rows.find((r) => r.service === service);
    expect(row('convexCalls')).toMatchObject({
      meter: null,
      measuredFor: '2026-11-28',
      detail: { kind: 'requests', posted: 31 },
    });
    expect(row('convexStorage')).toMatchObject({
      meter: { used: 360_000_000, limit: 500_000_000, pct: 72, status: 'warn' },
      measuredFor: '2026-11-28',
      detail: { kind: 'events', rows: 1000 },
    });
    expect(row('convexFiles')?.meter).toEqual({ used: 950_000_000, limit: 1_000_000_000, pct: 95, status: 'critical' });
    expect(row('push')).toMatchObject({ detail: { kind: 'push', expo: 120, web: 40, failed: 3 } });
    expect(row('easUpdate')).toMatchObject({
      meter: { used: 400, limit: 1000, pct: 40, status: 'ok' },
      measuredFor: '2026-10',
      detail: { kind: 'eas', month: '2026-10' },
    });
    // 29 Nov 10:00 Dhaka is still 28 Nov in Los Angeles: the quota day.
    expect(row('geminiLite')?.meter).toMatchObject({ used: 450, pct: 90, status: 'critical' });
    expect(degraded).toEqual({ aiOff: ['intake'], aiState: 'over', fallbackPct: 80 });
  });

  it('follows the S-30 settings and the free limits setting', async () => {
    const t = makeT();
    const admin = await person(t, 'admin');
    await t.run(async (ctx) => {
      await ctx.db.insert('usageCounters', { service: 'convex_files', metric: 'bytes', day: '2026-11-28', value: 75 });
      await ctx.db.insert('settings', { key: 'usageWarnPct', value: 80 });
      await ctx.db.insert('settings', {
        key: 'usage.limits',
        value: { dbStorageBytes: 1000, fileStorageBytes: 100, easUpdateUsers: 1000 },
      });
    });
    const { rows, warnPct } = await admin.as.query(api.admin.usage.get, {});
    expect(warnPct).toBe(80);
    expect(rows.find((r) => r.service === 'convexFiles')?.meter).toEqual({
      used: 75,
      limit: 100,
      pct: 75,
      status: 'ok',
    });
  });
});

describe('SCR-A08 EAS Update users (monthly entry)', () => {
  it('a real admin enters this month’s count; audited with the change; never a number of a person', async () => {
    const t = makeT();
    const admin = await person(t, 'admin');
    await admin.as.mutation(api.admin.usage.setEasUpdateUsers, { users: 320 });
    vi.setSystemTime(DAY_29 + HOUR);
    await admin.as.mutation(api.admin.usage.setEasUpdateUsers, { users: 412 });
    expect(await counters(t)).toEqual(['eas_update.users 2026-11 412']);
    const usage = await admin.as.query(api.admin.usage.get, {});
    expect(usage.rows.find((r) => r.service === 'easUpdate')?.meter).toMatchObject({ used: 412, pct: 41 });

    const audits = await t.run((ctx) => ctx.db.query('auditLog').collect());
    expect(audits.map((a) => [a.action, a.isDemo, a.meta])).toEqual([
      ['usage_recorded', false, { month: '2026-11', from: '—', to: '320' }],
      ['usage_recorded', false, { month: '2026-11', from: '320', to: '412' }],
    ]);
    const list = await admin.as.query(api.admin.audit.list, { paginationOpts: { numItems: 5, cursor: null } });
    expect(list.page[0]).toMatchObject({ action: 'usage_recorded', change: { from: '320', to: '412' } });
    expect(JSON.stringify(usage)).not.toMatch(PHONE);
  });

  it('a whole number from 0', async () => {
    const t = makeT();
    const admin = await person(t, 'admin');
    for (const users of [-1, 2.5, Number.NaN, 20_000_000]) {
      const error = await admin.as
        .mutation(api.admin.usage.setEasUpdateUsers, { users })
        .then(() => null)
        .catch((e: unknown) => readAppError(e));
      expect(error, String(users)).toMatchObject({
        code: 'ERR_VALIDATION',
        field: 'users',
        messageKey: 'admin.usageEasInvalid',
      });
    }
    await admin.as.mutation(api.admin.usage.setEasUpdateUsers, { users: 0 });
    expect(await counters(t)).toEqual(['eas_update.users 2026-11 0']);
  });
});
