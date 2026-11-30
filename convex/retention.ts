/**
 * Retention (specs §6.6 daily 03:00 Asia/Dhaka, PRD §5.9) — the deletion part (P3, Q-049): accounts whose deletion
 * fell due (S-27) are purged (`_lib/deletion.ts`). Each purge is also planned at the moment the person asked; the
 * daily run is the safety net (and follows a changed S-27). AI log rows older than S-36 days go too (PRD §6.2 rule 5,
 * P4). Slips (S-26), personal fields (S-35) and event roll-ups join this job with their features.
 */
import { v } from 'convex/values';

import { internal } from './_generated/api';
import { internalMutation } from './_generated/server';
import { writeAudit } from './_lib/audit';
import { purgeAccount } from './_lib/deletion';
import { getSettings } from './_lib/settings';
import { deletionDue } from './rules/myData';
import { DAY_MS } from './rules/time';

/** AI log rows deleted per transaction; the job repeats itself until none is older than S-36 days. */
const AI_LOG_BATCH = 200;

/** Every account whose deletion is due gets its own purge run (one transaction each). */
export const daily = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const { deletionDays } = await getSettings(ctx);
    const pending = await ctx.db
      .query('profiles')
      .withIndex('by_status', (q) => q.eq('status', 'deletion_pending'))
      .collect();
    for (const profile of pending) {
      const requestedAt = profile.deletionRequestedAt;
      if (requestedAt === undefined || !deletionDue(requestedAt, deletionDays, now)) continue;
      await ctx.scheduler.runAfter(0, internal.retention.purge, { profileId: profile._id, requestedAt });
    }
    await ctx.scheduler.runAfter(0, internal.retention.purgeAiLog, {});
    return null;
  },
});

/** `aiCalls` rows older than `aiLogRetentionDays` (S-36), oldest first (`by_creation_time`). */
export const purgeAiLog = internalMutation({
  args: {},
  handler: async (ctx) => {
    const { aiLogRetentionDays } = await getSettings(ctx);
    const cutoff = Date.now() - aiLogRetentionDays * DAY_MS;
    const old = await ctx.db
      .query('aiCalls')
      .withIndex('by_creation_time', (q) => q.lt('_creationTime', cutoff))
      .take(AI_LOG_BATCH);
    for (const row of old) await ctx.db.delete(row._id);
    if (old.length === AI_LOG_BATCH) await ctx.scheduler.runAfter(0, internal.retention.purgeAiLog, {});
    return null;
  },
});

/**
 * Purges one account — only while it is still `deletion_pending` from the same request and that request is due, so a
 * cancelled (or cancelled and asked again) deletion never runs early. Repeats itself until the account is gone.
 */
export const purge = internalMutation({
  args: { profileId: v.id('profiles'), requestedAt: v.number() },
  handler: async (ctx, { profileId, requestedAt }) => {
    const profile = await ctx.db.get(profileId);
    if (!profile || profile.status !== 'deletion_pending' || profile.deletionRequestedAt !== requestedAt) return null;
    const now = Date.now();
    const { deletionDays } = await getSettings(ctx);
    if (!deletionDue(requestedAt, deletionDays, now)) return null;
    if ((await purgeAccount(ctx, profile, now)) === 'more') {
      await ctx.scheduler.runAfter(0, internal.retention.purge, { profileId, requestedAt });
      return null;
    }
    await writeAudit(ctx, {
      actor: 'system',
      isDemo: profile.isDemo,
      action: 'deletion_completed',
      targetType: 'profile',
      targetId: profileId,
      meta: { requestedAt },
    });
    return null;
  },
});
