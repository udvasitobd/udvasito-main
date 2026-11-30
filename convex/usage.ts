/**
 * The nightly free-tier count (specs §6.6 daily 03:00 Asia/Dhaka "usage counters", SCR-A08; Q-067). For the Dhaka
 * day that just ended it writes into `usageCounters`:
 * - `push` — notifications sent to the app (`expo_sent`) and to browsers (`webpush_sent`), and `failed` ones;
 * - `requests` `posted` — blood requests posted (each one runs matching, waves and alerts: the main driver of
 *   function calls);
 * - `convex_files` `bytes` — every stored file (slip photos, exports) at the time of the count;
 * - `convex_storage` `events_rows` / `events_bytes` — the events table so far (rows, and their size estimated from
 *   their JSON), carried forward day by day so a night reads only one day of events. The first run starts at the
 *   first event and catches up one day per transaction. When retention starts deleting old events, it must take
 *   them off these totals.
 * Both worlds count: the free limits are the whole platform's. No person's id, name or number is stored.
 */
import { internal } from './_generated/api';
import { internalMutation, type MutationCtx } from './_generated/server';
import { latestCounter, putCounter } from './_lib/usage';
import { addDays, dhakaDate, dhakaMidnight } from './rules/time';
import { documentBytes } from './rules/usage';

const dayRange = (day: string) => ({ from: dhakaMidnight(day), to: dhakaMidnight(addDays(day, 1)) });

async function countPush(ctx: MutationCtx, day: string) {
  const { from, to } = dayRange(day);
  const rows = await ctx.db
    .query('notifications')
    .withIndex('by_creation_time', (q) => q.gte('_creationTime', from).lt('_creationTime', to))
    .collect();
  const sent = (channel: string) => rows.filter((r) => r.channel === channel && r.status === 'sent').length;
  await putCounter(ctx, 'push', 'expo_sent', day, sent('expo'));
  await putCounter(ctx, 'push', 'webpush_sent', day, sent('webpush'));
  await putCounter(ctx, 'push', 'failed', day, rows.filter((r) => r.status === 'failed').length);
}

async function countRequests(ctx: MutationCtx, day: string) {
  const { from, to } = dayRange(day);
  const rows = await ctx.db
    .query('requests')
    .withIndex('by_creation_time', (q) => q.gte('_creationTime', from).lt('_creationTime', to))
    .collect();
  await putCounter(ctx, 'requests', 'posted', day, rows.length);
}

/** Every stored file. Small by design: slips go when their request closes, exports when they expire (ADRs §3). */
async function countFiles(ctx: MutationCtx, day: string) {
  const files = await ctx.db.system.query('_storage').withIndex('by_creation_time').collect();
  await putCounter(
    ctx,
    'convex_files',
    'bytes',
    day,
    files.reduce((sum, file) => sum + file.size, 0),
  );
}

/** Runs at 03:00 Asia/Dhaka; counts the day that just ended. */
export const measure = internalMutation({
  args: {},
  handler: async (ctx) => {
    const day = addDays(dhakaDate(Date.now()), -1);
    await countPush(ctx, day);
    await countRequests(ctx, day);
    await countFiles(ctx, day);
    await ctx.scheduler.runAfter(0, internal.usage.countEvents, {});
    return { day };
  },
});

/** Adds the next uncounted day of events to the running totals; repeats until yesterday is counted. */
export const countEvents = internalMutation({
  args: {},
  handler: async (ctx) => {
    const today = dhakaDate(Date.now());
    const rows = await latestCounter(ctx, 'convex_storage', 'events_rows');
    const bytes = await latestCounter(ctx, 'convex_storage', 'events_bytes');
    let day: string;
    if (rows) day = addDays(rows.day, 1);
    else {
      const first = await ctx.db.query('events').order('asc').first();
      if (!first) return { day: null, done: true };
      day = dhakaDate(first._creationTime);
    }
    if (day >= today) return { day: null, done: true };

    const { from, to } = dayRange(day);
    const events = await ctx.db
      .query('events')
      .withIndex('by_creation_time', (q) => q.gte('_creationTime', from).lt('_creationTime', to))
      .collect();
    await putCounter(ctx, 'convex_storage', 'events_rows', day, (rows?.value ?? 0) + events.length);
    await putCounter(
      ctx,
      'convex_storage',
      'events_bytes',
      day,
      (bytes?.value ?? 0) + events.reduce((sum, e) => sum + documentBytes(e), 0),
    );
    const done = addDays(day, 1) >= today;
    if (!done) await ctx.scheduler.runAfter(0, internal.usage.countEvents, {});
    return { day, done };
  },
});
