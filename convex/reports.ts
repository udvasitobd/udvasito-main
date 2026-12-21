/**
 * `reports.create` (specs SCR-C01, §6; PRD §5.8, F-801; story D08; Q-035): every report goes to the moderation queue
 * and to the admins (NTF-17); the automatic freezes apply at once, pending review:
 * - "Asked for money" → the reported account is frozen (it can still view its own request; G6).
 * - "Fake request" from a donor confirmed on the request → contact details on that request are paused.
 * "Block this person" blocks the subject both ways (`_lib/blocks.ts`). 10 reports a day per person.
 */
import { v } from 'convex/values';

import type { Doc, Id } from './_generated/dataModel';
import type { QueryCtx } from './_generated/server';
import { activeAdmins } from './_lib/admins';
import { reviewItemText } from './_lib/alertText';
import { writeAudit } from './_lib/audit';
import { memberMutation, type CallerMutationCtx } from './_lib/auth';
import { addBlock } from './_lib/blocks';
import { standDown } from './_lib/claims';
import { refreshDonorLive } from './_lib/donors';
import { releasePlacesBetween } from './_lib/slots';
import { appError, validationError } from './_lib/errors';
import { logEvent } from './_lib/events';
import { sendAlert } from './_lib/push';
import { linkedPost, ownLinked } from './_lib/sharedLinks';
import { rateLimitedError, rateLimiter } from './_lib/rateLimits';
import { volunteerProfileOf } from './_lib/volunteers';
import { reportAutoAction, reportSeverity, type ReportAutoAction, type ReportLink } from './rules/reports';
import { checkReportDetails, type ReportReason } from './rules/validation';

const reportReason = v.union(v.literal('fake'), v.literal('money'), v.literal('harassment'), v.literal('other'));

/** How the reporter and the subject met through the request (`rules/reports.ts`), and the reporter's answer to it. */
async function linkOf(
  ctx: QueryCtx,
  request: Doc<'requests'>,
  reporterId: Id<'profiles'>,
  subjectId: Id<'profiles'>,
): Promise<{ link: ReportLink; reporterConfirmed: boolean }> {
  const responseOf = async (profileId: Id<'profiles'>) => {
    const donor = await ctx.db
      .query('donorProfiles')
      .withIndex('by_profile', (q) => q.eq('profileId', profileId))
      .first();
    if (!donor) return null;
    return ctx.db
      .query('responses')
      .withIndex('by_request_donor', (q) => q.eq('requestId', request._id).eq('donorProfileId', donor._id))
      .first();
  };
  // Answered from a shared link (wave 0, no volunteer — Q-077): met through it, but chose it themselves.
  let fromLink: { link: ReportLink; reporterConfirmed: boolean } | null = null;
  if (request.requesterId === subjectId) {
    const response = await responseOf(reporterId);
    const reporterConfirmed = response?.state === 'confirmed';
    if (response && (response.wave !== 0 || response.viaVolunteerId !== undefined)) {
      return { link: 'requester', reporterConfirmed };
    }
    if (response) fromLink = { link: 'fromLink', reporterConfirmed };
  }
  if (request.requesterId === reporterId && (await responseOf(subjectId))) {
    return { link: 'donor', reporterConfirmed: false };
  }
  // V09: the volunteer the hotline showed the family, and that family (whether or not the number still shows).
  const shown = async (familyId: Id<'profiles'>, volunteerId: Id<'profiles'>) =>
    (
      await ctx.db
        .query('contactReveals')
        .withIndex('by_viewer_request', (q) => q.eq('viewerId', familyId).eq('requestId', request._id))
        .collect()
    ).some((r) => r.subjectId === volunteerId && r.reason === 'volunteer_hotline');
  if (request.requesterId === reporterId && (await shown(reporterId, subjectId))) {
    return { link: 'volunteer', reporterConfirmed: false };
  }
  if (request.requesterId === subjectId && (await shown(subjectId, reporterId))) {
    return { link: 'requester', reporterConfirmed: false };
  }
  // A volunteer who claimed the request or opened its case (SCR-V03).
  if (request.requesterId === subjectId) {
    const claimer = request.claimedByVolunteerId ? await ctx.db.get(request.claimedByVolunteerId) : null;
    const opened = (
      await ctx.db
        .query('contactReveals')
        .withIndex('by_viewer_request', (q) => q.eq('viewerId', reporterId).eq('requestId', request._id))
        .collect()
    ).some((r) => r.subjectId === subjectId && r.reason === 'volunteer_case');
    if (claimer?.profileId === reporterId || opened) return { link: 'requester', reporterConfirmed: false };
  }
  return fromLink ?? { link: 'none', reporterConfirmed: false };
}

export const create = memberMutation({
  args: {
    subjectId: v.id('profiles'),
    requestId: v.optional(v.id('requests')),
    reason: reportReason,
    details: v.optional(v.string()),
    block: v.boolean(),
  },
  handler: async (ctx, args) => {
    const reporter = ctx.caller.profile;
    const details = checkReportDetails(args.details);
    if (!details.ok) throw validationError(details.error);

    const subject = await ctx.db.get(args.subjectId);
    if (!subject || subject._id === reporter._id || subject.isDemo !== reporter.isDemo) throw appError('ERR_NOT_FOUND');
    const request = args.requestId ? await ctx.db.get(args.requestId) : null;
    if (args.requestId && (!request || request.isDemo !== reporter.isDemo)) throw appError('ERR_NOT_FOUND');
    // A report that names a request must be about someone met through it.
    const { link, reporterConfirmed } = request
      ? await linkOf(ctx, request, reporter._id, subject._id)
      : { link: 'none' as const, reporterConfirmed: false };
    if (request && link === 'none') throw appError('ERR_NOT_FOUND');

    return await fileReport(ctx, { subject, request, link, reporterConfirmed, ...args, details: details.value });
  },
});

/**
 * `reports.createForLink` (F-1002, Q-077) — "Report a problem" on a shared link (`/report/<slug>`): a report about the
 * person who posted the request, filed as `reports.create` does without the "met through the request" condition — so
 * the automatic freezes apply only when the reporter really did meet them on it (alerted, not just answered the link).
 * One's own request (or one theirs was merged into) cannot be reported. A link whose request was merged into someone else's is about the person who
 * posted (and shared) it, not the other requester.
 */
export const createForLink = memberMutation({
  args: { slug: v.string(), reason: reportReason, details: v.optional(v.string()), block: v.boolean() },
  handler: async (ctx, args) => {
    const reporter = ctx.caller.profile;
    const details = checkReportDetails(args.details);
    if (!details.ok) throw validationError(details.error);
    const linked = await linkedPost(ctx, args.slug, reporter.isDemo, 'sharedLinks');
    if (ownLinked(linked, reporter._id)) throw appError('ERR_NOT_FOUND');
    const { posted, request: shown } = linked;
    // Merged into the same person's other request: that one, where people answered; else the one they posted.
    const request = posted.requesterId === shown.requesterId ? shown : posted;
    const subject = await ctx.db.get(request.requesterId);
    if (!subject || subject.isDemo !== reporter.isDemo) throw appError('ERR_NOT_FOUND');
    const { link, reporterConfirmed } = await linkOf(ctx, request, reporter._id, subject._id);
    const { reason, block } = args;
    return await fileReport(ctx, { subject, request, link, reporterConfirmed, reason, block, details: details.value });
  },
});

/**
 * Files a report the caller may make (checked by the caller): the moderation item, the automatic action that actually
 * changes something, the block, NTF-17 to the admins and `report_filed`. 10 a day per reporter.
 */
async function fileReport(
  ctx: CallerMutationCtx,
  input: {
    subject: Doc<'profiles'>;
    request: Doc<'requests'> | null;
    link: ReportLink;
    reporterConfirmed: boolean;
    reason: ReportReason;
    details: string | undefined;
    block: boolean;
  },
): Promise<{ autoAction?: ReportAutoAction }> {
  const reporter = ctx.caller.profile;
  const { subject, request, link, reporterConfirmed, reason, details } = input;
  const limit = await rateLimiter.limit(ctx, 'reportsPerDay', { key: reporter._id });
  if (!limit.ok) throw rateLimitedError(limit.retryAfter);

  // Only what actually changed is recorded as the report's automatic action.
  let autoAction = reportAutoAction({ reason, link, reporterConfirmed });
  if (autoAction === 'account_frozen' && subject.status !== 'active') autoAction = undefined;
  if (autoAction === 'reveals_frozen' && (!request || request.revealsFrozen)) autoAction = undefined;

  const isDemo = reporter.isDemo;
  const moderationItemId = await ctx.db.insert('moderationItems', {
    type: 'report',
    kind: reason,
    subjectId: subject._id,
    ...(request ? { requestId: request._id } : {}),
    severity: reportSeverity(reason, autoAction),
    status: 'open',
    isDemo,
  });
  await ctx.db.insert('reports', {
    reporterId: reporter._id,
    subjectId: subject._id,
    ...(request ? { requestId: request._id } : {}),
    reason: reason,
    ...(details !== undefined ? { details: details } : {}),
    ...(autoAction !== undefined ? { autoAction } : {}),
    moderationItemId,
    isDemo,
  });

  if (autoAction === 'account_frozen') {
    await ctx.db.patch(subject._id, { status: 'frozen' });
    // A frozen account can't act: a volunteer goes off duty and lets go of their claims; a donor stops matching.
    await standDown(ctx, await volunteerProfileOf(ctx, subject._id));
    await refreshDonorLive(ctx, subject._id);
    await writeAudit(ctx, {
      actor: 'system',
      isDemo,
      action: 'account_frozen_auto',
      targetType: 'profile',
      targetId: subject._id,
      meta: { moderationItemId },
    });
    await logEvent(ctx, { name: 'account_frozen', isDemo, actorRole: 'system' });
  }
  if (autoAction === 'reveals_frozen' && request) {
    await ctx.db.patch(request._id, { revealsFrozen: true });
    await writeAudit(ctx, {
      actor: 'system',
      isDemo,
      action: 'reveals_frozen_auto',
      targetType: 'request',
      targetId: request._id,
      meta: { moderationItemId },
    });
  }
  if (input.block) {
    await addBlock(ctx, reporter._id, subject._id);
    await releasePlacesBetween(ctx, reporter._id, subject._id, reporter.role);
  }

  // The alert opens the moderation queue (SCR-A02; Q-035, Q-064).
  for (const admin of await activeAdmins(ctx, isDemo)) {
    if (admin._id === reporter._id || admin._id === subject._id) continue;
    await sendAlert(ctx, {
      recipientId: admin._id,
      template: 'NTF-17',
      ...(request ? { requestId: request._id } : {}),
      ...reviewItemText(reason, admin.language),
      url: '/admin/moderation',
      androidChannel: 'updates',
      isDemo,
    });
  }
  await logEvent(ctx, {
    name: 'report_filed',
    isDemo,
    ...(request ? { requestId: request._id } : {}),
    actorRole: reporter.role,
    props: { reason },
  });
  return autoAction !== undefined ? { autoAction } : {};
}
