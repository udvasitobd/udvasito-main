/**
 * The stats job (`stats.computeSnapshots`, SCR-A01 data, `GET /public/stats`): the numbers equal a hand count on a
 * fixture, practice data never enters a real number (mixed fixture, §1.9 rule 5), a finished day is summarised once,
 * a quiet run only samples the volunteers, and the dashboard is for admins only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { api, internal } from './_generated/api';
import type { Doc, Id } from './_generated/dataModel';
import { readAppError } from './_lib/errors';
import { insertPlaces, insertProfile, makeT, signIn, type T } from './test.setup';

const T0 = Date.UTC(2026, 11, 3, 4, 0); // 10:00 Dhaka, Thu 3 Dec 2026
const SEC = 1000;
const MIN = 60 * SEC;
const DAY = 24 * 60 * MIN;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
});
afterEach(() => {
  vi.useRealTimers();
});

type Places = Awaited<ReturnType<typeof insertPlaces>> & { otherDistrictId: Id<'places'> };

async function setup() {
  const t = makeT();
  const base = await insertPlaces(t);
  const otherDistrictId = await t.run((ctx) =>
    ctx.db.insert('places', {
      level: 'district',
      code: '2099',
      nameEn: 'Elsewhere',
      nameBn: 'অন্যত্র',
      parentId: base.divisionId,
      lat: 23,
      lng: 91,
      isMetroThana: false,
      neighbourIds: [],
    }),
  );
  await t.run((ctx) => ctx.db.insert('settings', { key: 'pilotDistrictIds', value: [base.districtId] }));
  const { as: adminAs, userId } = await signIn(t, 'admin@example.com');
  const adminId = await insertProfile(t, userId, { name: 'Shapla Admin', role: 'admin', phoneVerified: true });
  return { t, where: { ...base, otherDistrictId } as Places, adminAs, adminId };
}

let rows = 0;
async function request(
  t: T,
  where: Places,
  requesterId: Id<'profiles'>,
  fields: Partial<Omit<Doc<'requests'>, '_id' | '_creationTime'>> = {},
) {
  rows += 1;
  return await t.run((ctx) =>
    ctx.db.insert('requests', {
      requesterId,
      source: 'form',
      clientId: `stats-${rows}`,
      bloodGroup: 'B+',
      component: 'whole_blood',
      isDengue: false,
      unitsNeeded: 1,
      unitsConfirmed: 0,
      divisionId: where.divisionId,
      districtId: where.districtId,
      upazilaId: where.upazilaId,
      approxLat: 22.33,
      approxLng: 91.83,
      neededBy: Date.now() + 2 * 60 * MIN,
      urgency: 'now',
      contactPhone: '+8801812345678',
      contactPhoneVerified: true,
      lang: 'en',
      publicSlug: `slug${rows}`,
      status: 'live',
      wave: 1,
      volunteerShownIds: [],
      fallbackShown: false,
      zeroEligibleAtPublish: false,
      verifiedBadge: false,
      slipStatus: 'none',
      revealsFrozen: false,
      hiddenByModerator: false,
      aiAssisted: false,
      isDemo: false,
      ...fields,
    }),
  );
}

type EventArgs = [
  at: number,
  name: string,
  requestId?: Id<'requests'>,
  props?: Record<string, string | number | boolean>,
  isDemo?: boolean,
];

/** Records an event at `at` (the job reads its time from `_creationTime`). */
async function event(
  t: T,
  at: number,
  name: string,
  requestId?: Id<'requests'>,
  props?: Record<string, string | number | boolean>,
  isDemo = false,
) {
  vi.setSystemTime(at);
  await t.run((ctx) =>
    ctx.db.insert('events', { name, isDemo, ...(requestId ? { requestId } : {}), ...(props ? { props } : {}) }),
  );
}

async function donorRow(t: T, where: Places, fields: Partial<Omit<Doc<'donorProfiles'>, '_id' | '_creationTime'>>) {
  rows += 1;
  const isDemo = fields.isDemo ?? false;
  const profileId = await insertProfile(t, `auth-stats-${rows}`, {
    name: `Donor ${rows}`,
    phone: `+88017${String(rows).padStart(8, '0')}`,
    phoneVerified: true,
    isDemo,
  });
  await t.run((ctx) =>
    ctx.db.insert('donorProfiles', {
      profileId,
      bloodGroup: 'B+',
      gender: 'male',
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
      healthConsentVersion: '2026-11-28-pilot',
      noShowAt: [],
      isDemo,
      ...fields,
    }),
  );
  return profileId;
}

async function volunteerRow(t: T, where: Places, isDemo: boolean, onDuty: boolean) {
  rows += 1;
  const profileId = await insertProfile(t, `auth-vol-${rows}`, {
    name: `Volunteer ${rows}`,
    phone: `+88019${String(rows).padStart(8, '0')}`,
    phoneVerified: true,
    role: 'volunteer',
    isDemo,
  });
  await t.run((ctx) =>
    ctx.db.insert('volunteerProfiles', {
      profileId,
      status: 'approved',
      upazilaIds: [where.upazilaId],
      districtIds: [],
      motivation: 'Help families.',
      numberDisplayConsentAt: Date.now(),
      onDuty,
      activeClaims: 0,
      isDemo,
    }),
  );
}

/** convex-test moves the clock 1 ms when two writes would share a time. */
const near = (actual: number, expected: number) => actual >= expected && actual < expected + 1000;

const run = (t: T, force?: boolean) =>
  t.mutation(internal.stats.computeSnapshots, force === undefined ? {} : { force });
const snapshot = (t: T, key: 'admin' | 'public') =>
  t.run((ctx) =>
    ctx.db
      .query('statsSnapshots')
      .withIndex('by_key', (q) => q.eq('key', key))
      .unique(),
  );

/**
 * The same three real requests as the hand-counted fixture in `rules/stats.test.ts`, plus a practice request with its
 * own events, practice donors, a practice volunteer on duty and a practice moderation item — none of which may move
 * a real number.
 */
async function mixedFixture(t: T, where: Places, adminId: Id<'profiles'>) {
  const r1 = await request(t, where, adminId, { urgency: 'now', status: 'closed', closeReason: 'fulfilled' });
  const r2 = await request(t, where, adminId, { urgency: 'today', status: 'covered', unitsConfirmed: 1 });
  const r3 = await request(t, where, adminId, { urgency: 'now', districtId: where.otherDistrictId });
  const p1 = await request(t, where, adminId, { urgency: 'now', isDemo: true });

  // Written in time order: convex-test keeps creation times increasing.
  const log: EventArgs[] = [];
  log.push([T0, 'request_published', r1]);
  log.push([T0 + 40 * SEC, 'wave_sent', r1, { n: 1, size: 5 }]);
  log.push([T0 + 41 * SEC, 'notification_sent', r1, { template: 'NTF-01', channel: 'push' }]);
  log.push([T0 + 2 * MIN, 'notification_opened', r1, { wave: 1 }]);
  log.push([T0 + 10 * MIN, 'donor_accepted', r1, { wave: 1 }]);
  log.push([T0 + 10 * MIN, 'contact_shared', r1, { mode: 'mutual' }]);
  log.push([T0 + MIN, 'request_published', r2]);
  log.push([T0 + MIN + 20 * SEC, 'wave_sent', r2, { n: 1, size: 3 }]);
  log.push([T0 + 6 * MIN, 'wave_sent', r2, { n: 2, size: 4 }]);
  log.push([T0 + 7 * MIN, 'notification_opened', r2, { wave: 2 }]);
  log.push([T0 + 31 * MIN, 'donor_accepted', r2, { wave: 2 }]);
  log.push([T0 + 31 * MIN, 'contact_shared', r2, { mode: 'donor_calls' }]);
  log.push([T0 + 2 * MIN, 'request_published', r3]);
  log.push([T0 + 3 * MIN, 'wave_sent', r3, { n: 1, size: 0 }]);
  log.push([T0 + 120 * MIN, 'donation_reported_by_requester', r1, { outcome: 'donated', was: 'none' }]);
  log.push([T0 + 130 * MIN, 'donation_confirmed_by_donor', r1, { outcome: 'donated', was: 'none' }]);
  log.push([T0 + 140 * MIN, 'donation_confirmed_by_donor', r2, { outcome: 'not_yet', was: 'none' }]);
  log.push([T0 + 150 * MIN, 'request_closed', r1, { reason: 'fulfilled' }]);
  log.push([T0 + 150 * MIN, 'profile_completed', undefined, { underage: false, campaign: false }]);
  log.push([T0 + 150 * MIN, 'donor_profile_live', undefined, { bloodGroup: 'O+' }]);

  // Practice: published, alerted, accepted, contact shared, donated — and a fulfilled close.
  log.push([T0 + 5 * MIN, 'request_published', p1, undefined, true]);
  log.push([T0 + 5 * MIN + 10 * SEC, 'wave_sent', p1, { n: 1, size: 2 }, true]);
  log.push([T0 + 6 * MIN, 'donor_accepted', p1, { wave: 1 }, true]);
  log.push([T0 + 6 * MIN, 'contact_shared', p1, { mode: 'mutual' }, true]);
  log.push([T0 + 9 * MIN, 'donation_confirmed_by_donor', p1, { outcome: 'donated', was: 'none' }, true]);
  log.push([T0 + 10 * MIN, 'request_closed', p1, { reason: 'fulfilled' }, true]);
  log.push([T0 + 10 * MIN, 'profile_completed', undefined, { underage: false, campaign: false }, true]);

  log.sort((a, b) => a[0] - b[0]);
  for (const args of log) await event(t, ...args);

  vi.setSystemTime(T0 + 3 * 60 * MIN); // 13:00 Dhaka
  await donorRow(t, where, { bloodGroup: 'O+' });
  await donorRow(t, where, { bloodGroup: 'B+', availability: 'paused' });
  await donorRow(t, where, { bloodGroup: 'A+', live: false });
  await donorRow(t, where, { bloodGroup: 'O+', isDemo: true });
  await volunteerRow(t, where, false, true);
  await volunteerRow(t, where, false, false);
  await volunteerRow(t, where, true, true);
  for (const isDemo of [false, true]) {
    await t.run((ctx) =>
      ctx.db.insert('moderationItems', {
        type: 'flag',
        kind: 'money_mention',
        severity: 'medium',
        status: 'open',
        isDemo,
      }),
    );
  }
  return { r1, r2, r3, p1 };
}

describe('stats.computeSnapshots', () => {
  it('the dashboard numbers equal the hand count, and practice data never enters them', async () => {
    const { t, where, adminId, adminAs } = await setup();
    const { r3 } = await mixedFixture(t, where, adminId);
    await run(t);

    const dashboard = await adminAs.query(api.admin.dashboard.get, {});
    expect(dashboard).not.toBeNull();
    const { stats, computedAt } = dashboard!;
    expect(near(computedAt, T0 + 3 * 60 * MIN)).toBe(true);
    expect(stats.funnel).toEqual({
      steps: {
        published: 3,
        notified: 2,
        opened: 2,
        accepted: 2,
        contactShared: 2,
        reportedByRequester: 1,
        confirmedByDonor: 1,
      },
      responseRatePct: 100,
    });
    expect(stats.speed.month).toEqual({ firstWaveSec: 40, firstAcceptMin: 10, firstWaveCount: 3, firstAcceptCount: 1 });
    expect(stats.speed.week).toEqual(stats.speed.month);
    expect(stats.practiceFunnel.steps).toEqual({
      published: 1,
      notified: 1,
      opened: 0,
      accepted: 1,
      contactShared: 1,
      reportedByRequester: 0,
      confirmedByDonor: 1,
    });
    expect(stats.liveNow.open).toBe(2);
    const r3Doc = await t.run((ctx) => ctx.db.get(r3));
    expect(stats.liveNow.unconfirmedSince).toEqual([r3Doc!._creationTime]);
    expect(stats.liveNow.volunteersOnDuty).toBe(1);
    expect(stats.pool).toMatchObject({ live: 2, availableNow: 1, freshnessPct: 100 });
    expect(stats.pool.byGroup.find((g) => g.group === 'O+')).toEqual({ group: 'O+', live: 1, availableNow: 1 });
    expect(stats.participation.donorsLive).toBe(2);
    expect(stats.participation.registrations).toBe(1);
    expect(stats.participation.newDonorsByDay).toHaveLength(30);
    expect(stats.participation.newDonorsByDay.at(-1)).toEqual({ day: '2026-12-03', n: 1 });
    expect(stats.moderationOpen).toBe(1);
    expect(stats.coverage[13]).toEqual({ hour: 13, sampledDays: 1, coveredDays: 1 });
    expect(stats.coverage[12]).toEqual({ hour: 12, sampledDays: 0, coveredDays: 0 });
    expect(stats).not.toHaveProperty('meta');

    const publicRow = await snapshot(t, 'public');
    expect(publicRow!.data).toMatchObject({ donorsLive: 2, requestsHelped: 1, donationsConfirmed: 1 });
    expect(near(publicRow!.data.updatedAt, T0 + 3 * 60 * MIN)).toBe(true);
    expect(publicRow!.data.donorsByGroup).toMatchObject({ 'O+': 1, 'B+': 1, 'A+': 0, 'AB-': 0 });
  });

  it('a finished day is summarised once; its numbers stay in the 30 days and are not counted twice', async () => {
    const { t, where, adminId } = await setup();
    await mixedFixture(t, where, adminId);
    // Two days later, catching up three finished days per run until the history reaches yesterday.
    vi.setSystemTime(T0 + 2 * DAY);
    for (let i = 0; i < 12; i++) await run(t, true);
    const days = await t.run((ctx) =>
      ctx.db
        .query('dailyRollups')
        .withIndex('by_metric_day', (q) => q.eq('metric', 'stats_day').eq('day', '2026-12-03'))
        .collect(),
    );
    expect(days).toHaveLength(1);
    const admin = (await snapshot(t, 'admin'))!.data;
    expect(admin.meta.throughDay).toBe('2026-12-04');
    expect(admin.funnel.steps.published).toBe(3);
    expect(admin.participation.newDonorsByDay.find((d: { day: string }) => d.day === '2026-12-03').n).toBe(1);
    expect((await snapshot(t, 'public'))!.data).toMatchObject({ requestsHelped: 1, donationsConfirmed: 1 });

    // A day later still: the totals are carried, not added again.
    vi.setSystemTime(T0 + 3 * DAY);
    await run(t);
    expect((await snapshot(t, 'public'))!.data).toMatchObject({ requestsHelped: 1, donationsConfirmed: 1 });
    expect((await snapshot(t, 'admin'))!.data.meta.throughDay).toBe('2026-12-05');
  });

  it('31 days later the requests have left the 30-day window', async () => {
    const { t, where, adminId } = await setup();
    await mixedFixture(t, where, adminId);
    await run(t);
    vi.setSystemTime(T0 + 31 * DAY);
    for (let i = 0; i < 12; i++) await run(t, true);
    const admin = (await snapshot(t, 'admin'))!.data;
    expect(admin.funnel.steps.published).toBe(0);
    expect(admin.speed.month.firstWaveSec).toBeNull();
  });

  it('a run with nothing new only samples the volunteers and marks the public numbers checked; a new event or an hour brings a full run', async () => {
    const { t, where, adminId } = await setup();
    await volunteerRow(t, where, false, true);
    await run(t);
    const first = (await snapshot(t, 'admin'))!.computedAt;

    vi.setSystemTime(T0 + 5 * MIN);
    await run(t);
    expect((await snapshot(t, 'admin'))!.computedAt).toBe(first);
    // The same numbers, checked now: the landing page's "last update" is this run (Q-079 review).
    expect(near((await snapshot(t, 'public'))!.data.updatedAt, T0 + 5 * MIN)).toBe(true);
    const sample = await t.run((ctx) =>
      ctx.db
        .query('dailyRollups')
        .withIndex('by_metric_day', (q) => q.eq('metric', 'volunteers_on_duty').eq('day', '2026-12-03'))
        .unique(),
    );
    expect(sample!.dims.hours[10]).toBe(1);

    await event(t, T0 + 6 * MIN, 'request_published', await request(t, where, adminId));
    vi.setSystemTime(T0 + 10 * MIN);
    await run(t);
    expect(near((await snapshot(t, 'admin'))!.computedAt, T0 + 10 * MIN)).toBe(true);

    vi.setSystemTime(T0 + 75 * MIN);
    await run(t);
    expect(near((await snapshot(t, 'admin'))!.computedAt, T0 + 75 * MIN)).toBe(true);
  });

  it('reads the live donors again only after donor events or 6 hours', async () => {
    const { t, where } = await setup();
    await donorRow(t, where, { bloodGroup: 'O+' });
    await run(t);
    await donorRow(t, where, { bloodGroup: 'O-' });
    vi.setSystemTime(T0 + 61 * MIN);
    await run(t);
    expect((await snapshot(t, 'admin'))!.data.pool.live).toBe(1);
    await event(t, T0 + 62 * MIN, 'donor_profile_live', undefined, { bloodGroup: 'O-' });
    vi.setSystemTime(T0 + 65 * MIN);
    await run(t);
    expect((await snapshot(t, 'admin'))!.data.pool.live).toBe(2);
    await donorRow(t, where, { bloodGroup: 'A-' });
    vi.setSystemTime(T0 + 65 * MIN + 6 * 60 * MIN);
    await run(t);
    expect((await snapshot(t, 'admin'))!.data.pool.live).toBe(3);
  });
});

describe('admin.dashboard', () => {
  async function codeOf(promise: Promise<unknown>) {
    try {
      await promise;
      return null;
    } catch (error) {
      return readAppError(error)?.code ?? String(error);
    }
  }

  it('admins only; null before the first run; "recompute" runs the job', async () => {
    const { t, adminAs } = await setup();
    const { as: memberAs, userId } = await signIn(t, 'member@example.com');
    await insertProfile(t, userId, { name: 'Rahima Akter' });
    const { as: volunteerAs, userId: volunteerUser } = await signIn(t, 'vol@example.com');
    await insertProfile(t, volunteerUser, { name: 'Nusrat Jahan', role: 'volunteer' });
    expect(await codeOf(memberAs.query(api.admin.dashboard.get, {}))).toBe('ERR_FORBIDDEN');
    expect(await codeOf(volunteerAs.query(api.admin.dashboard.get, {}))).toBe('ERR_FORBIDDEN');
    expect(await codeOf(memberAs.mutation(api.admin.dashboard.recompute, {}))).toBe('ERR_FORBIDDEN');
    expect(await codeOf(t.query(api.admin.dashboard.get, {}))).toBe('ERR_UNAUTHENTICATED');

    expect(await adminAs.query(api.admin.dashboard.get, {})).toBeNull();
    await adminAs.mutation(api.admin.dashboard.recompute, {});
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(await adminAs.query(api.admin.dashboard.get, {})).not.toBeNull();
  });
});

describe('GET /public/stats', () => {
  it('503 before the first run; then the public numbers, cached 5 minutes, for the web app only', async () => {
    const { t, where, adminId } = await setup();
    const before = await t.fetch('/public/stats', { method: 'GET' });
    expect(before.status).toBe(503);
    expect(before.headers.get('Cache-Control')).toBe('no-store');

    await mixedFixture(t, where, adminId);
    await run(t);
    const after = await t.fetch('/public/stats', { method: 'GET' });
    expect(after.status).toBe(200);
    expect(after.headers.get('Cache-Control')).toBe('public, max-age=300');
    expect(after.headers.get('Access-Control-Allow-Origin')).toMatch(/^https?:\/\//);
    const body = await after.json();
    expect(Object.keys(body).sort()).toEqual([
      'donationsConfirmed',
      'donorsByGroup',
      'donorsLive',
      'requestsHelped',
      'updatedAt',
    ]);
    expect(body.donorsLive).toBe(2);
  });
});
