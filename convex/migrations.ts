/**
 * One-off data migrations (CLAUDE.md rule 15: optional field → backfill in batches → required). Each is an internal
 * mutation that works in batches and schedules itself until nothing is left, so it is safe to run again.
 *
 * Run once per deployment after the deploy that adds the field:
 *   npx convex run migrations:auditWorld            (the developer's dev deployment)
 *   npx convex run --prod migrations:auditWorld     (the deployment `npx convex deploy` targets)
 */
import { internal } from './_generated/api';
import type { Doc } from './_generated/dataModel';
import { internalMutation, type MutationCtx } from './_generated/server';

const BATCH = 200;

/** The world of an audit row written before rows carried one (Q-065): the actor's, else what it was about. */
async function worldOf(ctx: MutationCtx, row: Doc<'auditLog'>): Promise<boolean> {
  // As `writeAudit` now: an operator making or resetting practice accounts, and setting changes, are real.
  if (row.action.startsWith('demo_') || row.action === 'setting_changed') return false;
  if (row.actorId !== undefined) return (await ctx.db.get(row.actorId))?.isDemo ?? false;
  const tables = { profile: 'profiles', request: 'requests', moderation_item: 'moderationItems' } as const;
  const table = tables[row.targetType as keyof typeof tables];
  if (table === undefined) return false; // settings and the like belong to the real platform
  const id = ctx.db.normalizeId(table, row.targetId);
  return (id ? (await ctx.db.get(id))?.isDemo : undefined) ?? false;
}

/** Q-065: give every audit row written before 2026-11-29 its world, so SCR-A06 can show it. */
export const auditWorld = internalMutation({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db
      .query('auditLog')
      .withIndex('by_world', (q) => q.eq('isDemo', undefined))
      .take(BATCH);
    for (const row of rows) await ctx.db.patch(row._id, { isDemo: await worldOf(ctx, row) });
    if (rows.length === BATCH) await ctx.scheduler.runAfter(0, internal.migrations.auditWorld, {});
    return { updated: rows.length, done: rows.length < BATCH };
  },
});
