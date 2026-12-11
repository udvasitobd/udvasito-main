/**
 * Free-tier usage counters (`usageCounters`, specs SCR-A08; Q-067): one value per service, metric and day (a Dhaka
 * date, or a "YYYY-MM" month for a monthly count). Written by the nightly `usage.measure` job and by an admin's
 * monthly entry; read by `admin.usage.get`.
 */
import { MINUTE } from '@convex-dev/rate-limiter';

import type { Doc } from '../_generated/dataModel';
import type { MutationCtx, QueryCtx } from '../_generated/server';
import { aiQuotaState, pacificDate } from '../rules/aiQuota';
import type { Settings } from '../rules/settings';
import { rateLimiter } from './rateLimits';

/** The newest count of one metric of a service, or null before the first count. */
export async function latestCounter(
  ctx: QueryCtx,
  service: string,
  metric: string,
): Promise<Doc<'usageCounters'> | null> {
  return await ctx.db
    .query('usageCounters')
    .withIndex('by_service_metric_day', (q) => q.eq('service', service).eq('metric', metric))
    .order('desc')
    .first();
}

/** Writes the count of one metric for one day; a second run for the same day replaces it (the job may repeat). */
export async function putCounter(ctx: MutationCtx, service: string, metric: string, day: string, value: number) {
  const row = await ctx.db
    .query('usageCounters')
    .withIndex('by_service_metric_day', (q) => q.eq('service', service).eq('metric', metric).eq('day', day))
    .unique();
  if (row) await ctx.db.patch(row._id, { value });
  else await ctx.db.insert('usageCounters', { service, metric, day, value });
}

/** Today's calls to one Gemini model (`aiQuota`, the Pacific quota day). */
export async function aiQuotaUsed(ctx: QueryCtx, day: string, model: string): Promise<number> {
  const row = await ctx.db
    .query('aiQuota')
    .withIndex('by_day_model', (q) => q.eq('day', day).eq('model', model))
    .unique();
  return row?.count ?? 0;
}

/**
 * Takes one call to a model for a feature that comes after intake (PRD §6.3: the assistant, the weekly summary): only
 * while the day's use is under the cut-off (`aiFallbackPct`) and the per-minute limit has room. A refusal costs nothing.
 */
export async function reserveLowPriorityAi(ctx: MutationCtx, settings: Settings, model: string): Promise<boolean> {
  const { liteDaily, liteRpm } = settings['ai.limits'];
  if (liteRpm < 1) return false;
  const day = pacificDate(Date.now());
  const quota = await ctx.db
    .query('aiQuota')
    .withIndex('by_day_model', (q) => q.eq('day', day).eq('model', model))
    .unique();
  if (aiQuotaState(quota?.count ?? 0, liteDaily, settings.aiFallbackPct) !== 'under') return false;
  const minute = { key: model, config: { kind: 'fixed window', rate: liteRpm, period: MINUTE } } as const;
  if (!(await rateLimiter.limit(ctx, 'aiPerMinute', minute)).ok) return false;
  if (quota) await ctx.db.patch(quota._id, { count: quota.count + 1 });
  else await ctx.db.insert('aiQuota', { day, model, count: 1 });
  return true;
}
