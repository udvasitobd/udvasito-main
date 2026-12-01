/**
 * The stats job — specs §6.6 "every 5 min: `stats.computeSnapshots` (public + admin)", the data of SCR-A01 and
 * `GET /public/stats`. The numbers themselves are pure functions in `rules/stats.ts`.
 *
 * Reads are kept small because the free plan allows about 1 GB of database reads a month (ADRs §3, design rule
 * "indexes + pre-computed stats"):
 * - Each finished Dhaka day is summarised once from its events (`dailyRollups` `stats_day`) and kept in one
 *   `stats_history` row with the last 29 days, so a run reads one row instead of a month of events.
 * - A run first compares the newest event with the snapshot; when nothing happened it only records the volunteer
 *   sample (Q-062) and stops. At least once an hour it recomputes anyway (time moves "available now" and waits).
 * - The live donor list is read only when donor-related events happened, or every 6 hours.
 * Practice data (`isDemo`) never enters these numbers; the practice funnel is computed apart from practice events
 * (index `events.by_demo`), so "Reset practice data" empties it at once.
 */
import { v } from 'convex/values';

import { internal } from './_generated/api';
import type { Doc } from './_generated/dataModel';
import { internalMutation, internalQuery, type MutationCtx } from './_generated/server';
import { getSettings } from './_lib/settings';
import type { BloodGroup } from './rules/compatibility';
import * as stats from './rules/stats';
import { addDays, dhakaDate, dhakaMidnight } from './rules/time';

/** Finished days in the 30-day window (today is the 30th) and in the 7-day window. */
const MONTH_DAYS = 29;
const WEEK_DAYS = 6;
/** A full recompute at least this often, even when nothing happened. */
const FULL_EVERY_MS = 60 * 60 * 1000;
/** The live donor list is read again at least this often. */
const POOL_EVERY_MS = 6 * 60 * 60 * 1000;
/** Finished days summarised per run while catching up (first run, or after a pause). */
const DAYS_PER_RUN = 3;
/** Events after which the donor pool is read again. */
const POOL_EVENTS = new Set([
  'donor_profile_live',
  'availability_changed',
  'phone_verified',
  'donation_confirmed_by_donor',
  'account_frozen',
  'profile_completed',
]);

const OPEN_STATUSES = ['live', 'covered'] as const;

export type AdminStats = {
  meta: { lastEventAt: number; throughDay: string; poolAt: number };
  liveNow: {
    open: number;
    /** When each open request without a confirmed donor began its search — the screen counts "waiting > 15 min". */
    unconfirmedSince: number[];
    volunteersOnDuty: number;
  };
  pool: stats.Pool & { freshDays: number; computedAt: number };
  speed: { week: stats.Speed; month: stats.Speed };
  funnel: stats.Funnel;
  practiceFunnel: stats.Funnel;
  participation: {
    donorsLive: number;
    newDonorsByDay: { day: string; n: number }[];
    registrations: number;
    campaignSignups: { code: string; n: number }[];
  };
  coverage: stats.CoverageHour[];
  moderationOpen: number;
};

export type PublicStats = {
  donorsByGroup: Record<BloodGroup, number>;
  donorsLive: number;
  requestsHelped: number;
  donationsConfirmed: number;
  updatedAt: number;
};

type History = {
  days: stats.DaySummary[];
  totals: { donations: number; fulfilled: number };
  /** The last finished day summarised; the next run goes on from the day after. */
  throughDay: string;
};
/** `dailyRollups.day` of the single history row. */
const HISTORY_DAY = 'all';

async function rollup(ctx: MutationCtx, metric: string, day: string) {
  return await ctx.db
    .query('dailyRollups')
    .withIndex('by_metric_day', (q) => q.eq('metric', metric).eq('day', day))
    .unique();
}

async function putRollup(ctx: MutationCtx, metric: string, day: string, dims: unknown, value: number) {
  const row = await rollup(ctx, metric, day);
  if (row) await ctx.db.patch(row._id, { dims, value });
  else await ctx.db.insert('dailyRollups', { metric, day, dims, value });
}

/** The one history row: the last 29 finished days, the all-time totals and the last day summarised. */
async function readHistory(ctx: MutationCtx): Promise<History | null> {
  const row = await rollup(ctx, 'stats_history', HISTORY_DAY);
  return row ? (row.dims as History) : null;
}

const toStatEvent = (e: Doc<'events'>): stats.StatEvent => ({
  name: e.name,
  at: e._creationTime,
  ...(e.requestId !== undefined ? { requestId: e.requestId } : {}),
  ...(e.props !== undefined ? { props: e.props as Record<string, unknown> } : {}),
});

/** The real events of [from, to). */
async function realEvents(ctx: MutationCtx, from: number, to: number) {
  const rows = await ctx.db
    .query('events')
    .withIndex('by_creation_time', (q) => q.gte('_creationTime', from).lt('_creationTime', to))
    .collect();
  return rows.filter((e) => !e.isDemo);
}

/** Urgency and district of the requests published in `events` (one read each — a few a day). */
async function factsOf(ctx: MutationCtx, events: readonly Doc<'events'>[], pilot: readonly string[]) {
  const facts = new Map<string, stats.RequestFacts>();
  for (const e of events) {
    if (e.name !== 'request_published' || e.requestId === undefined || facts.has(e.requestId)) continue;
    const request = await ctx.db.get(e.requestId);
    if (!request) continue;
    facts.set(e.requestId, {
      urgencyNow: request.urgency === 'now',
      inPilot: pilot.length === 0 || pilot.includes(request.districtId),
    });
  }
  return facts;
}

/** One Dhaka day of real events and the adult profiles completed that day. */
async function summariseDay(ctx: MutationCtx, day: string, until: number, pilot: readonly string[]) {
  const from = dhakaMidnight(day);
  const to = Math.min(dhakaMidnight(addDays(day, 1)), until);
  const events = await realEvents(ctx, from, to);
  const profiles = await ctx.db
    .query('profiles')
    .withIndex('by_creation_time', (q) => q.gte('_creationTime', from).lt('_creationTime', to))
    .collect();
  const codes = profiles.filter((p) => !p.isDemo && p.status !== 'underage_blocked').map((p) => p.campaignCode);
  const summary = stats.summariseDay(day, events.map(toStatEvent), await factsOf(ctx, events, pilot), codes);
  return { summary, events };
}

/**
 * Summarises the finished days not in the history yet, oldest first, at most `DAYS_PER_RUN` per run, and moves the
 * history on. The first run starts with the day of the first event ever, so the all-time totals (public numbers) miss
 * nothing and an empty database is caught up at once. Returns the history and the last day it covers.
 */
async function catchUp(ctx: MutationCtx, now: number, pilot: readonly string[]) {
  const lastFinished = stats.lastFinishedDay(now);
  let history = await readHistory(ctx);
  let next: string;
  if (history) next = addDays(history.throughDay, 1);
  else {
    const first = await ctx.db.query('events').order('asc').first();
    if (!first || dhakaDate(first._creationTime) > lastFinished) return { history: null, throughDay: lastFinished };
    next = dhakaDate(first._creationTime);
  }
  for (let added = 0; next <= lastFinished && added < DAYS_PER_RUN; added += 1) {
    const { summary } = await summariseDay(ctx, next, now, pilot);
    await putRollup(ctx, 'stats_day', next, summary, 1);
    const windowStart = addDays(next, -(MONTH_DAYS - 1));
    history = {
      days: [...(history?.days ?? []).filter((d) => d.day >= windowStart), summary],
      totals: {
        donations: (history?.totals.donations ?? 0) + summary.real.donations,
        fulfilled: (history?.totals.fulfilled ?? 0) + summary.real.fulfilled,
      },
      throughDay: next,
    };
    next = addDays(next, 1);
  }
  if (history) await putRollup(ctx, 'stats_history', HISTORY_DAY, history, history.days.length);
  return { history, throughDay: history?.throughDay ?? lastFinished };
}

async function volunteersOnDuty(ctx: MutationCtx) {
  const onDuty = await ctx.db
    .query('volunteerProfiles')
    .withIndex('by_duty', (q) => q.eq('isDemo', false).eq('status', 'approved').eq('onDuty', true))
    .collect();
  return onDuty.length;
}

/** Records this run's volunteer sample in today's row (Q-062). */
async function sampleDuty(ctx: MutationCtx, now: number, onDuty: number) {
  const day = dhakaDate(now);
  const row = await rollup(ctx, 'volunteers_on_duty', day);
  const hours = stats.addDutySample((row?.dims as stats.DutySamples | undefined)?.hours, stats.dhakaHour(now), onDuty);
  await putRollup(ctx, 'volunteers_on_duty', day, { day, hours }, Math.max(...hours.map((h) => h ?? 0)));
}

async function snapshotRow(ctx: MutationCtx, key: 'admin' | 'public') {
  return await ctx.db
    .query('statsSnapshots')
    .withIndex('by_key', (q) => q.eq('key', key))
    .unique();
}

async function putSnapshot(ctx: MutationCtx, key: 'admin' | 'public', data: unknown, now: number) {
  const row = await snapshotRow(ctx, key);
  if (row) await ctx.db.patch(row._id, { data, computedAt: now });
  else await ctx.db.insert('statsSnapshots', { key, data, computedAt: now });
}

/**
 * Nothing new since the last full run, so the public numbers still stand: they were checked now. The landing page says
 * "Updated every 5 minutes · last update …" (Q-079), so its time is this run's, not the last full run's.
 */
async function markPublicChecked(ctx: MutationCtx, now: number) {
  const row = await snapshotRow(ctx, 'public');
  if (row) await ctx.db.patch(row._id, { data: { ...(row.data as PublicStats), updatedAt: now }, computedAt: now });
}

/** Every 5 minutes (crons.ts); `force` from "Recompute" on the dashboard. */
export const computeSnapshots = internalMutation({
  args: { force: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    const now = Date.now();
    const onDuty = await volunteersOnDuty(ctx);
    await sampleDuty(ctx, now, onDuty);

    const row = await snapshotRow(ctx, 'admin');
    const previous = row ? (row.data as AdminStats) : null;
    const newest = await ctx.db.query('events').order('desc').first();
    const lastEventAt = newest?._creationTime ?? 0;
    const lastFinished = stats.lastFinishedDay(now);
    const due =
      args.force === true ||
      previous === null ||
      lastEventAt > previous.meta.lastEventAt ||
      now - row!.computedAt >= FULL_EVERY_MS ||
      previous.meta.throughDay < lastFinished;
    if (!due) {
      await markPublicChecked(ctx, now);
      return null;
    }

    const settings = await getSettings(ctx);
    const pilot = settings.pilotDistrictIds;
    const { history, throughDay } = await catchUp(ctx, now, pilot);

    // Today so far.
    const today = dhakaDate(now);
    const { summary: todaySummary, events: todayEvents } = await summariseDay(ctx, today, now + 1, pilot);
    const month = [...(history?.days ?? []).filter((d) => d.day >= addDays(today, -MONTH_DAYS)), todaySummary];
    const week = month.filter((d) => d.day >= addDays(today, -WEEK_DAYS));
    const monthRequests = stats.mergeRequests(month.map((d) => d.real));

    // Practice area: all its events since the last reset, never mixed with the real numbers.
    const practiceEvents = await ctx.db
      .query('events')
      .withIndex('by_demo', (q) => q.eq('isDemo', true))
      .collect();
    const practiceFunnel = stats.funnelOf(stats.summariseRequests(practiceEvents.map(toStatEvent), new Map()));

    // Live tables.
    const open: Doc<'requests'>[] = [];
    for (const status of OPEN_STATUSES) {
      open.push(
        ...(await ctx.db
          .query('requests')
          .withIndex('by_status_district', (q) => q.eq('isDemo', false).eq('status', status))
          .collect()),
      );
    }
    const moderationOpen = (
      await ctx.db
        .query('moderationItems')
        .withIndex('by_status', (q) => q.eq('isDemo', false).eq('status', 'open'))
        .collect()
    ).length;

    const poolStale =
      previous === null ||
      now - previous.pool.computedAt >= POOL_EVERY_MS ||
      todayEvents.some((e) => e._creationTime > previous.meta.poolAt && POOL_EVENTS.has(e.name));
    let pool = previous?.pool ?? null;
    if (poolStale || pool === null) {
      const donors = await ctx.db
        .query('donorProfiles')
        .withIndex('by_match', (q) => q.eq('isDemo', false).eq('live', true))
        .collect();
      pool = { ...stats.poolOf(donors, now, stats.FRESHNESS_DAYS), freshDays: stats.FRESHNESS_DAYS, computedAt: now };
    }

    const coverageDays: stats.DutySamples[] = [];
    for (const day of stats.daysEndingWith(today, WEEK_DAYS + 1)) {
      const sample = await rollup(ctx, 'volunteers_on_duty', day);
      if (sample) coverageDays.push(sample.dims as stats.DutySamples);
    }

    const admin: AdminStats = {
      meta: { lastEventAt, throughDay, poolAt: pool.computedAt },
      liveNow: {
        open: open.length,
        unconfirmedSince: open.filter((r) => r.unitsConfirmed === 0).map((r) => r.liveSince ?? r._creationTime),
        volunteersOnDuty: onDuty,
      },
      pool,
      speed: { week: stats.speedOf(stats.mergeRequests(week.map((d) => d.real))), month: stats.speedOf(monthRequests) },
      funnel: stats.funnelOf(monthRequests),
      practiceFunnel,
      participation: {
        donorsLive: pool.live,
        newDonorsByDay: stats.perDay(stats.daysEndingWith(today, MONTH_DAYS + 1), month, (d) => d.newDonors),
        registrations: month.reduce((sum, d) => sum + d.registrations, 0),
        campaignSignups: stats.campaignTotals(month),
      },
      coverage: stats.coverageOf(coverageDays),
      moderationOpen,
    };
    const publicStats: PublicStats = {
      donorsByGroup: Object.fromEntries(pool.byGroup.map((g) => [g.group, g.live])) as Record<BloodGroup, number>,
      donorsLive: pool.live,
      requestsHelped: (history?.totals.fulfilled ?? 0) + todaySummary.real.fulfilled,
      donationsConfirmed: (history?.totals.donations ?? 0) + todaySummary.real.donations,
      updatedAt: now,
    };
    await putSnapshot(ctx, 'admin', admin, now);
    await putSnapshot(ctx, 'public', publicStats, now);
    return null;
  },
});

/** `GET /public/stats` (specs §6.5): the public snapshot, or null before the first run. */
export const publicSnapshot = internalQuery({
  args: {},
  handler: async (ctx): Promise<PublicStats | null> => {
    const row = await ctx.db
      .query('statsSnapshots')
      .withIndex('by_key', (q) => q.eq('key', 'public'))
      .unique();
    return row ? (row.data as PublicStats) : null;
  },
});

/** For `admin.dashboard.recompute`: runs the job now, whatever changed. */
export async function scheduleRecompute(ctx: MutationCtx) {
  await ctx.scheduler.runAfter(0, internal.stats.computeSnapshots, { force: true });
}
