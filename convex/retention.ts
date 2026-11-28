/**
 * Retention (specs §6.6 daily 03:00 Asia/Dhaka, PRD §5.9) — the deletion part (P3, Q-049): accounts whose deletion
 * fell due (S-27) are purged (`_lib/deletion.ts`). Each purge is also planned at the moment the person asked; the
 * daily run is the safety net (and follows a changed S-27). Slips (S-26), personal fields (S-35), AI logs (S-36) and
 * event roll-ups join this job with their features.
 */
import { v } from 'convex/values';

import { internal } from './_generated/api';
import { internalMutation } from './_generated/server';
import { writeAudit } from './_lib/audit';
import { purgeAccount } from './_lib/deletion';
import { getSettings } from './_lib/settings';
import { deletionDue } from './rules/myData';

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
      action: 'deletion_completed',
      targetType: 'profile',
      targetId: profileId,
      meta: { requestedAt },
    });
    return null;
  },
});
