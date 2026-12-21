/**
 * Retention (specs §6.6 daily 03:00 Asia/Dhaka, PRD §5.9) — the deletion part (P3, Q-049): accounts whose deletion
 * fell due (S-27) are purged (`_lib/deletion.ts`). Each purge is also planned at the moment the person asked; the
 * daily run is the safety net (and follows a changed S-27). AI log rows older than S-36 days go too (PRD §6.2 rule 5,
 * P4). Hospital slip photos go at most S-26 days after their request closed, and uploads no request kept are deleted
 * (P7, Q-081). Personal fields (S-35) and event roll-ups join this job with their features.
 */
import { v } from 'convex/values';

import { internal } from './_generated/api';
import { internalMutation } from './_generated/server';
import { writeAudit } from './_lib/audit';
import { purgeAccount } from './_lib/deletion';
import { getSettings } from './_lib/settings';
import { deleteStoredFile } from './_lib/slips';
import { deletionDue } from './rules/myData';
import { slipDeleteCutoff } from './rules/slips';
import { DAY_MS } from './rules/time';

/** AI log rows deleted per transaction; the job repeats itself until none is older than S-36 days. */
const AI_LOG_BATCH = 200;
/** Slip photos deleted per transaction; the job repeats itself until none is due. */
const SLIP_BATCH = 100;
/** Uploads at least a day old are checked (an upload is kept by `requests.attachSlip` within seconds)… */
const UPLOAD_MIN_AGE_MS = DAY_MS;
/** …this many stored files per transaction; the sweep repeats itself, oldest first, until it has seen every one. */
const UPLOAD_BATCH = 100;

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
    await ctx.scheduler.runAfter(0, internal.retention.deleteSlips, {});
    await ctx.scheduler.runAfter(0, internal.retention.sweepUploads, {});
    await ctx.scheduler.runAfter(0, internal.trips.expire, {}); // shared trips a planned run missed (Q-096)
    return null;
  },
});

/**
 * S-26 (Q-081): the slip photo of every request closed long enough ago that the next daily run would be past
 * `slipDeleteMaxDaysAfterClose` days (`slipDeleteCutoff`) is deleted — also while `features.slips` is off. The request
 * keeps its verified badge; the slip is `none` again. Practice requests too.
 */
export const deleteSlips = internalMutation({
  args: {},
  handler: async (ctx) => {
    const { slipDeleteMaxDaysAfterClose } = await getSettings(ctx);
    const cutoff = slipDeleteCutoff(Date.now(), slipDeleteMaxDaysAfterClose);
    const due = [];
    for (const isDemo of [false, true]) {
      for (const slipStatus of ['pending', 'approved', 'rejected'] as const) {
        const closed = await ctx.db
          .query('requests')
          .withIndex('by_slip', (q) => q.eq('isDemo', isDemo).eq('slipStatus', slipStatus).eq('status', 'closed'))
          .collect();
        due.push(...closed.filter((request) => (request.closedAt ?? 0) <= cutoff));
      }
    }
    for (const request of due.slice(0, SLIP_BATCH)) {
      if (request.slipFileId) await deleteStoredFile(ctx, request.slipFileId);
      await ctx.db.patch(request._id, {
        slipFileId: undefined,
        slipStatus: 'none',
        slipReviewedBy: undefined,
        slipReviewReason: undefined,
      });
    }
    if (due.length > SLIP_BATCH) await ctx.scheduler.runAfter(0, internal.retention.deleteSlips, {});
    return null;
  },
});

/**
 * Uploads nothing kept (Q-081): a slip photo whose `attachSlip` never arrived, or an export whose row was never
 * written. A stored file is kept by a request's slip (`slipFileId`) or by an export (`exports.fileId`); a new kind of
 * stored file must be added here before it ships, or this job deletes it. Every file a day or more old is looked at
 * each day, however old (a missed day leaves nothing behind) — kept files are few: slips go S-26 days after their
 * request closed, exports when they expire. `after`: the creation time the run before stopped at.
 */
export const sweepUploads = internalMutation({
  args: { after: v.optional(v.number()) },
  handler: async (ctx, { after }) => {
    const files = await ctx.db.system
      .query('_storage')
      .withIndex('by_creation_time', (q) =>
        q.gt('_creationTime', after ?? 0).lte('_creationTime', Date.now() - UPLOAD_MIN_AGE_MS),
      )
      .take(UPLOAD_BATCH);
    for (const file of files) {
      const [slip, exported] = await Promise.all([
        ctx.db
          .query('requests')
          .withIndex('by_slipFileId', (q) => q.eq('slipFileId', file._id))
          .first(),
        ctx.db
          .query('exports')
          .withIndex('by_fileId', (q) => q.eq('fileId', file._id))
          .first(),
      ]);
      if (!slip && !exported) await ctx.storage.delete(file._id);
    }
    const last = files[UPLOAD_BATCH - 1];
    if (last) await ctx.scheduler.runAfter(0, internal.retention.sweepUploads, { after: last._creationTime });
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
