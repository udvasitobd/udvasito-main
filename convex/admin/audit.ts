/**
 * `admin.audit.list` — specs §6.4, SCR-A06 (PRD F-804; story A03; Q-065). Read-only: the audit log of the caller's
 * world, newest first, 50 to a page, filtered by who acted, by action and by date. Nothing here edits or deletes a
 * row. Each row names the actor and what was acted on; no phone number is read or returned.
 */
import { paginationOptsValidator } from 'convex/server';
import { v } from 'convex/values';

import type { Doc, Id } from '../_generated/dataModel';
import type { QueryCtx } from '../_generated/server';
import { AUDIT_ACTIONS } from '../_lib/audit';
import { adminQuery } from '../_lib/auth';
import { appError } from '../_lib/errors';

const action = v.union(...AUDIT_ACTIONS.map((a) => v.literal(a)));

type Row = Doc<'auditLog'>;

/** What a row is about, in words an admin recognises. */
type Target =
  | { type: 'person'; profileId: Id<'profiles'>; name: string | null }
  | { type: 'request'; requestId: Id<'requests'>; bloodGroup: Doc<'requests'>['bloodGroup'] | null }
  | { type: 'item'; itemId: Id<'moderationItems'>; kind: Doc<'moderationItems'>['kind'] | null }
  | { type: 'setting'; key: string }
  | { type: 'drive'; code: string; change: DriveChange }
  | { type: 'other' };

/** `campaign_saved` keeps the drive's code and what changed (Q-078): the row says which drive, even after a rename. */
const DRIVE_CHANGES = ['created', 'renamed', 'ended', 'reopened'] as const;
type DriveChange = (typeof DRIVE_CHANGES)[number];
function driveOf(row: Row): Target {
  const meta = row.meta as Record<string, unknown> | undefined;
  const change = DRIVE_CHANGES.find((c) => c === meta?.change);
  return typeof meta?.code === 'string' && change ? { type: 'drive', code: meta.code, change } : { type: 'other' };
}

/** `role_changed` / `status_changed` keep the before and after as short codes; `usage_recorded` as numbers. */
const CHANGES: ReadonlySet<string> = new Set(['role_changed', 'status_changed', 'usage_recorded']);
function changeOf(row: Row): { from: string; to: string } | null {
  if (!CHANGES.has(row.action)) return null;
  const meta = row.meta as Record<string, unknown> | undefined;
  return typeof meta?.from === 'string' && typeof meta?.to === 'string' ? { from: meta.from, to: meta.to } : null;
}

async function targetOf(ctx: QueryCtx, row: Row): Promise<Target> {
  switch (row.targetType) {
    case 'profile': {
      const id = ctx.db.normalizeId('profiles', row.targetId);
      if (!id) return { type: 'other' };
      return { type: 'person', profileId: id, name: (await ctx.db.get(id))?.name ?? null };
    }
    case 'request': {
      const id = ctx.db.normalizeId('requests', row.targetId);
      if (!id) return { type: 'other' };
      return { type: 'request', requestId: id, bloodGroup: (await ctx.db.get(id))?.bloodGroup ?? null };
    }
    case 'moderation_item': {
      const id = ctx.db.normalizeId('moderationItems', row.targetId);
      if (!id) return { type: 'other' };
      return { type: 'item', itemId: id, kind: (await ctx.db.get(id))?.kind ?? null };
    }
    case 'setting':
      return { type: 'setting', key: row.targetId };
    case 'campaign':
      return driveOf(row);
    default:
      return { type: 'other' };
  }
}

/** SCR-A06: newest first; `from`/`to` are the start and the end (exclusive) of the date range, ms. */
export const list = adminQuery({
  args: {
    actorId: v.optional(v.id('profiles')),
    action: v.optional(action),
    from: v.optional(v.number()),
    to: v.optional(v.number()),
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, args) => {
    const isDemo = ctx.caller.isDemo;
    const from = args.from ?? 0;
    const to = args.to ?? Number.MAX_SAFE_INTEGER;

    let query;
    if (args.actorId !== undefined) {
      const actorId = args.actorId;
      const actor = await ctx.db.get(actorId);
      if (!actor || actor.isDemo !== isDemo) throw appError('ERR_NOT_FOUND');
      query = ctx.db
        .query('auditLog')
        .withIndex('by_actor', (q) => q.eq('actorId', actorId).gte('_creationTime', from).lt('_creationTime', to))
        .filter((q) =>
          args.action === undefined
            ? q.eq(q.field('isDemo'), isDemo)
            : q.and(q.eq(q.field('isDemo'), isDemo), q.eq(q.field('action'), args.action)),
        );
    } else if (args.action !== undefined) {
      const chosen = args.action;
      query = ctx.db
        .query('auditLog')
        .withIndex('by_world_action', (q) =>
          q.eq('isDemo', isDemo).eq('action', chosen).gte('_creationTime', from).lt('_creationTime', to),
        );
    } else {
      query = ctx.db
        .query('auditLog')
        .withIndex('by_world', (q) => q.eq('isDemo', isDemo).gte('_creationTime', from).lt('_creationTime', to));
    }
    const result = await query.order('desc').paginate(args.paginationOpts);

    const people = new Map<Id<'profiles'>, Doc<'profiles'> | null>();
    const page = [];
    for (const row of result.page) {
      let actor: { profileId: Id<'profiles'>; name: string | null } | null = null;
      if (row.actorId !== undefined) {
        if (!people.has(row.actorId)) people.set(row.actorId, await ctx.db.get(row.actorId));
        actor = { profileId: row.actorId, name: people.get(row.actorId)?.name ?? null };
      }
      page.push({
        auditId: row._id,
        at: row._creationTime,
        action: row.action,
        actor,
        actorRole: row.actorRole,
        target: await targetOf(ctx, row),
        change: changeOf(row),
        reason: row.reason ?? null,
      });
    }
    return { ...result, page };
  },
});
