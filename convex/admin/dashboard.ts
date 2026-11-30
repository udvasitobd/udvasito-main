/**
 * SCR-A01 · Dashboard — specs §6.4 `admin.dashboard` / `admin.recomputeStats` (here `admin.dashboard.get` /
 * `admin.dashboard.recompute`). The numbers come only from the stats snapshot (computed every 5 minutes, ADR-002),
 * never from a live scan, and never include practice data except the practice funnel, shown apart (§1.9 rule 5).
 */
import { adminMutation, adminQuery } from '../_lib/auth';
import { scheduleRecompute, type AdminStats } from '../stats';

/** The admin snapshot and when it was computed; null before the first run ("Stats are being prepared"). */
export const get = adminQuery({
  args: {},
  handler: async (ctx): Promise<{ computedAt: number; stats: Omit<AdminStats, 'meta'> } | null> => {
    const row = await ctx.db
      .query('statsSnapshots')
      .withIndex('by_key', (q) => q.eq('key', 'admin'))
      .unique();
    if (!row) return null;
    const { meta: _meta, ...stats } = row.data as AdminStats;
    return { computedAt: row.computedAt, stats };
  },
});

/** "Recompute now" (the missing-snapshot banner): runs the stats job at once. */
export const recompute = adminMutation({
  args: {},
  handler: async (ctx) => {
    await scheduleRecompute(ctx);
    return null;
  },
});
