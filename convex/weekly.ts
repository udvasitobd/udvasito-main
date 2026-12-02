/**
 * Weekly summary (F-908, US-A10, Q-092; switch `weeklySummary`) — the data side; the AI call is in `ai/weekly.ts`
 * (a Node action). Every Monday 09:00 Dhaka (specs §6.6) the last Monday–Sunday week's numbers are taken from the
 * stats job's day summaries (real data only), next to the week before, and kept as one `dailyRollups` row per week
 * (`weekly_summary`, the last 12). The AI only words them — while `ai.features.summary` is on and the day's Flash-Lite
 * use is under the PRD §6.3 cut-off (the summary is the lowest priority); otherwise the numbers stand alone.
 */
import { MINUTE } from '@convex-dev/rate-limiter';
import { v } from 'convex/values';

import { internalMutation, type MutationCtx, type QueryCtx } from './_generated/server';
import { adminQuery } from './_lib/auth';
import { logEvent } from './_lib/events';
import { rateLimiter } from './_lib/rateLimits';
import { getSettings } from './_lib/settings';
import { aiQuotaState, pacificDate } from './rules/aiQuota';
import type { DaySummary } from './rules/stats';
import { lastWeekStart, weekDays, weekNumbers, WEEKLY_KEEP, type WeeklySummary } from './rules/weekly';
import { addDays } from './rules/time';

const METRIC = 'weekly_summary';
/** The stats job's single history row (`stats.ts`). */
const HISTORY = { metric: 'stats_history', day: 'all' } as const;
/** The AI log keeps this much of each text (as intake). */
const LOG_TEXT_MAX = 2000;

const rows = (ctx: QueryCtx) => ctx.db.query('dailyRollups').withIndex('by_metric_day', (q) => q.eq('metric', METRIC));

/** One AI call for the summary, if the switch, the per-minute limit and the PRD §6.3 cut-off allow it. */
async function reserveAi(ctx: MutationCtx, model: string): Promise<boolean> {
  const settings = await getSettings(ctx);
  if (!settings['ai.features'].summary) return false;
  const { liteDaily, liteRpm } = settings['ai.limits'];
  if (liteRpm < 1) return false;
  const day = pacificDate(Date.now());
  const quota = await ctx.db
    .query('aiQuota')
    .withIndex('by_day_model', (q) => q.eq('day', day).eq('model', model))
    .unique();
  if (aiQuotaState(quota?.count ?? 0, liteDaily, settings.aiFallbackPct) !== 'under') return false;
  const minute = { key: model, config: { kind: 'fixed window', rate: liteRpm, period: MINUTE } } as const;
  if (!(await rateLimiter.check(ctx, 'aiPerMinute', minute)).ok) return false;
  await rateLimiter.limit(ctx, 'aiPerMinute', minute);
  if (quota) await ctx.db.patch(quota._id, { count: quota.count + 1 });
  else await ctx.db.insert('aiQuota', { day, model, count: 1 });
  return true;
}

/**
 * The week to summarise and its numbers, with an AI call reserved when `wantAi` and allowed. Null while the switch is
 * off. `now` decides the week (the last finished Monday–Sunday).
 */
export const prepare = internalMutation({
  args: { now: v.number(), wantAi: v.boolean() },
  handler: async (ctx, { now, wantAi }) => {
    const settings = await getSettings(ctx);
    if (!settings.features.weeklySummary) return null;
    const history = await ctx.db
      .query('dailyRollups')
      .withIndex('by_metric_day', (q) => q.eq('metric', HISTORY.metric).eq('day', HISTORY.day))
      .unique();
    const days = ((history?.dims as { days?: DaySummary[] } | undefined)?.days ?? []) as DaySummary[];
    const week = lastWeekStart(now);
    const model = settings['ai.models'].lite;
    return {
      week,
      numbers: weekNumbers(weekDays(week), days),
      previous: weekNumbers(weekDays(addDays(week, -7)), days),
      model,
      ai: wantAi ? await reserveAi(ctx, model) : false,
    };
  },
});

const numbers = v.object({
  requests: v.number(),
  accepted: v.number(),
  donations: v.number(),
  fulfilled: v.number(),
  firstAcceptMin: v.union(v.number(), v.null()),
  registrations: v.number(),
  newDonors: v.number(),
  campaignSignups: v.number(),
});

/** Keeps the week's summary (replacing a run of the same week), drops weeks beyond 12, and logs the AI call if any. */
export const store = internalMutation({
  args: {
    week: v.string(),
    numbers,
    previous: numbers,
    text: v.union(v.object({ en: v.string(), bn: v.string() }), v.null()),
    call: v.optional(
      v.object({
        model: v.string(),
        ok: v.boolean(),
        errorKind: v.optional(v.string()),
        inputRedacted: v.string(),
        output: v.string(),
        latencyMs: v.number(),
      }),
    ),
  },
  handler: async (ctx, { call, ...summary }): Promise<null> => {
    const dims: WeeklySummary = { ...summary, computedAt: Date.now() };
    const existing = await ctx.db
      .query('dailyRollups')
      .withIndex('by_metric_day', (q) => q.eq('metric', METRIC).eq('day', summary.week))
      .unique();
    if (existing) await ctx.db.patch(existing._id, { dims, value: 1 });
    else await ctx.db.insert('dailyRollups', { metric: METRIC, day: summary.week, dims, value: 1 });
    for (const old of (await rows(ctx).order('desc').collect()).slice(WEEKLY_KEEP)) await ctx.db.delete(old._id);

    if (call) {
      await ctx.db.insert('aiCalls', {
        feature: 'summary',
        model: call.model,
        ok: call.ok,
        ...(call.errorKind !== undefined ? { errorKind: call.errorKind } : {}),
        inputRedacted: call.inputRedacted.slice(0, LOG_TEXT_MAX),
        output: call.output.slice(0, LOG_TEXT_MAX),
        latencyMs: call.latencyMs,
        isDemo: false,
      });
      await logEvent(ctx, {
        name: 'ai_call',
        isDemo: false,
        actorRole: 'system',
        props: {
          feature: 'summary',
          model: call.model,
          ok: call.ok,
          errorKind: call.errorKind ?? null,
          latencyMs: call.latencyMs,
        },
      });
    }
    return null;
  },
});

/** The newest weekly summary for SCR-A01 (null before the first one); null while the switch is off or for practice. */
export const latest = adminQuery({
  args: {},
  handler: async (ctx) => {
    if (!(await getSettings(ctx)).features.weeklySummary || ctx.caller.isDemo) return null;
    const row = await rows(ctx).order('desc').first();
    return { summary: row ? (row.dims as WeeklySummary) : null };
  },
});
