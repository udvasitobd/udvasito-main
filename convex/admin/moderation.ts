/**
 * `admin.moderation.*` — specs §6.4 (SCR-A02 queue, SCR-A03 item; PRD F-803; story A02; Q-035, Q-050, Q-064).
 *
 * One queue of reports and automatic flags, in the caller's world only. A decision needs a reason (VAL-18), closes the
 * item, writes `moderation_decided` (and `status_changed` when the person's status changes) and tells the person with
 * NTF-14 — except a "Dismiss" that changes nothing they could see, so nobody learns they were reported (Q-064). The
 * effects come from `rules/moderation.ts`. No phone number is read or returned here.
 */
import { v } from 'convex/values';

import type { Doc, Id } from '../_generated/dataModel';
import type { MutationCtx, QueryCtx } from '../_generated/server';
import { isAdminRole, otherActiveAdmins } from '../_lib/admins';
import { decisionNoticeText } from '../_lib/alertText';
import { writeAudit } from '../_lib/audit';
import { adminMutation, adminQuery, type Caller } from '../_lib/auth';
import { standDown } from '../_lib/claims';
import { refreshDonorLive } from '../_lib/donors';
import { appError, validationError } from '../_lib/errors';
import { logEvent } from '../_lib/events';
import { sendAlert } from '../_lib/push';
import { closeRequest } from '../_lib/requestLifecycle';
import { requestPlaceNames } from '../_lib/requestPlace';
import { getSettings } from '../_lib/settings';
import { volunteerProfileOf } from '../_lib/volunteers';
import {
  allowedDecisions,
  decisionEffects,
  DECISIONS,
  offersLift,
  queueOrder,
  suspendDaysValid,
  type Decision,
  type ItemFacts,
} from '../rules/moderation';
import { mayManage } from '../rules/people';
import { checkReason } from '../rules/validation';

const DAY_MS = 24 * 60 * 60 * 1000;
/** At most this many items per list; the oldest open items come first, so none waits unseen. */
const LIST_LIMIT = 200;
const TRAIL_LIMIT = 30;

const kind = v.union(
  v.literal('fake'),
  v.literal('money'),
  v.literal('harassment'),
  v.literal('other'),
  v.literal('request_farming'),
  v.literal('money_mention'),
  v.literal('reveal_volume'),
  v.literal('signup_burst'),
);
const decision = v.union(...DECISIONS.map((d) => v.literal(d)));

type Item = Doc<'moderationItems'>;
type AutoAction = NonNullable<Doc<'reports'>['autoAction']>;

async function itemOf(ctx: QueryCtx, caller: Caller, itemId: Id<'moderationItems'>): Promise<Item> {
  const item = await ctx.db.get(itemId);
  if (!item || item.isDemo !== caller.isDemo) throw appError('ERR_NOT_FOUND');
  return item;
}

async function reportsOf(ctx: QueryCtx, itemId: Id<'moderationItems'>) {
  return ctx.db
    .query('reports')
    .withIndex('by_item', (q) => q.eq('moderationItemId', itemId))
    .collect();
}

const autoActionsOf = (reports: readonly Doc<'reports'>[]): AutoAction[] => [
  ...new Set(reports.flatMap((r) => (r.autoAction ? [r.autoAction] : []))),
];

/** What `rules/moderation.ts` needs about this item, for this admin. */
function factsOf(
  caller: Caller,
  subject: Doc<'profiles'> | null,
  request: Doc<'requests'> | null,
  autoActions: readonly AutoAction[],
): ItemFacts {
  return {
    subjectStatus: subject?.status ?? null,
    subjectIsCaller: subject?._id === caller.profile._id,
    mayManageSubject:
      subject !== null &&
      mayManage({ id: caller.profile._id, role: caller.role }, { id: subject._id, role: subject.role }),
    requestOfSubject: request !== null && (subject === null || request.requesterId === subject._id),
    requestHidden: request?.hiddenByModerator ?? false,
    accountPausedHere: autoActions.includes('account_frozen') && subject?.status === 'frozen',
    revealsPausedHere: autoActions.includes('reveals_frozen') && request?.revealsFrozen === true,
  };
}

// ── SCR-A02 · Queue ─────────────────────────────────────────────────────────

export const list = adminQuery({
  args: { status: v.union(v.literal('open'), v.literal('decided')), kind: v.optional(kind) },
  handler: async (ctx, args) => {
    const rows = await ctx.db
      .query('moderationItems')
      .withIndex('by_status', (q) => q.eq('isDemo', ctx.caller.isDemo).eq('status', args.status))
      .order(args.status === 'open' ? 'asc' : 'desc')
      .take(LIST_LIMIT);
    const items = [];
    for (const item of rows) {
      if (args.kind !== undefined && item.kind !== args.kind) continue;
      const subject = item.subjectId ? await ctx.db.get(item.subjectId) : null;
      const request = item.requestId ? await ctx.db.get(item.requestId) : null;
      const reports = item.type === 'report' ? await reportsOf(ctx, item._id) : [];
      items.push({
        itemId: item._id,
        type: item.type,
        kind: item.kind,
        severity: item.severity,
        status: item.status,
        createdAt: item._creationTime,
        decision: item.decision ?? null,
        decidedAt: item.decidedAt ?? null,
        subject: subject ? { name: subject.name, status: subject.status } : null,
        request: request
          ? { bloodGroup: request.bloodGroup, status: request.status, hidden: request.hiddenByModerator }
          : null,
        reportCount: reports.length,
        autoActions: autoActionsOf(reports),
      });
    }
    return queueOrder(items);
  },
});

// ── SCR-A03 · Item ──────────────────────────────────────────────────────────

/** Audit entries about the item, its person and its request, newest first. */
async function trailOf(ctx: QueryCtx, targetIds: readonly string[]) {
  const rows = (
    await Promise.all(
      targetIds.map((targetId) =>
        ctx.db
          .query('auditLog')
          .withIndex('by_target', (q) => q.eq('targetId', targetId))
          .order('desc')
          .take(TRAIL_LIMIT),
      ),
    )
  )
    .flat()
    .sort((a, b) => b._creationTime - a._creationTime)
    .slice(0, TRAIL_LIMIT);
  const names = new Map<string, string>();
  const trail = [];
  for (const row of rows) {
    let actorName: string | null = null;
    if (row.actorId) {
      if (!names.has(row.actorId)) names.set(row.actorId, (await ctx.db.get(row.actorId))?.name ?? '');
      actorName = names.get(row.actorId) || null;
    }
    trail.push({
      auditId: row._id,
      action: row.action,
      actorName,
      actorRole: row.actorRole,
      reason: row.reason ?? null,
      at: row._creationTime,
    });
  }
  return trail;
}

export const get = adminQuery({
  args: { itemId: v.id('moderationItems') },
  handler: async (ctx, args) => {
    const { caller } = ctx;
    const item = await itemOf(ctx, caller, args.itemId);
    const subject = item.subjectId ? await ctx.db.get(item.subjectId) : null;
    const request = item.requestId ? await ctx.db.get(item.requestId) : null;
    const reports = await reportsOf(ctx, item._id);
    const autoActions = autoActionsOf(reports);
    const facts = factsOf(caller, subject, request, autoActions);

    const reportRows = [];
    for (const report of reports) {
      const reporter = await ctx.db.get(report.reporterId);
      reportRows.push({
        reportId: report._id,
        reason: report.reason,
        details: report.details ?? null,
        autoAction: report.autoAction ?? null,
        reporterId: report.reporterId,
        reporterName: reporter?.name ?? null,
        at: report._creationTime,
      });
    }

    let subjectView = null;
    if (subject) {
      const [requests, reportsAbout, reveals, items] = await Promise.all([
        ctx.db
          .query('requests')
          .withIndex('by_requester_status', (q) => q.eq('requesterId', subject._id))
          .collect(),
        ctx.db
          .query('reports')
          .withIndex('by_subject', (q) => q.eq('subjectId', subject._id))
          .collect(),
        ctx.db
          .query('contactReveals')
          .withIndex('by_viewer', (q) => q.eq('viewerId', subject._id))
          .collect(),
        ctx.db
          .query('moderationItems')
          .withIndex('by_subject_kind', (q) => q.eq('subjectId', subject._id))
          .collect(),
      ]);
      subjectView = {
        profileId: subject._id,
        name: subject.name,
        role: subject.role,
        status: subject.status,
        phoneVerified: subject.phoneVerified,
        joinedAt: subject._creationTime,
        counts: {
          requests: requests.length,
          reports: reportsAbout.length,
          reveals: reveals.length,
          otherOpen: items.filter((i) => i.status === 'open' && i._id !== item._id).length,
        },
      };
    }

    let requestView = null;
    if (request) {
      const names = await requestPlaceNames(ctx, request);
      requestView = {
        requestId: request._id,
        bloodGroup: request.bloodGroup,
        component: request.component,
        unitsNeeded: request.unitsNeeded,
        neededBy: request.neededBy,
        status: request.status,
        closeReason: request.closeReason ?? null,
        hidden: request.hiddenByModerator,
        revealsFrozen: request.revealsFrozen,
        createdAt: request._creationTime,
        place: names.place,
        area: names.area,
      };
    }

    const decidedBy = item.decidedBy ? await ctx.db.get(item.decidedBy) : null;
    const open = item.status === 'open';
    const decisions = open ? allowedDecisions(facts) : [];
    return {
      itemId: item._id,
      type: item.type,
      kind: item.kind,
      severity: item.severity,
      status: item.status,
      createdAt: item._creationTime,
      decided: open
        ? null
        : {
            decision: item.decision ?? null,
            reason: item.decisionReason ?? null,
            byName: decidedBy?.name ?? null,
            at: item.decidedAt ?? null,
          },
      reports: reportRows,
      autoActions,
      subject: subjectView,
      request: requestView,
      trail: await trailOf(ctx, [item._id, ...(subject ? [subject._id] : []), ...(request ? [request._id] : [])]),
      /** What this admin may do (SCR-A03 shows only these). */
      can: {
        decisions,
        lift: decisions.filter((d) => offersLift(d, facts)),
        /** Which decisions send the person a message whatever the lift choice (the rest: only when lifting). */
        notifies: decisions.filter((d) => decisionEffects(d, facts, false).notice !== null),
        ownItem: open && facts.subjectIsCaller,
      },
    };
  },
});

// ── SCR-A03 · Decide ────────────────────────────────────────────────────────

async function setSubjectStatus(
  ctx: MutationCtx,
  caller: Caller,
  subject: Doc<'profiles'>,
  status: 'active' | 'suspended' | 'banned',
  reason: string,
  until: number | undefined,
  itemId: Id<'moderationItems'>,
): Promise<void> {
  if (subject.status === status) return;
  if (status !== 'active' && isAdminRole(subject.role) && !subject.isDemo) {
    if ((await otherActiveAdmins(ctx, subject._id)) === 0) throw appError('ERR_LAST_ADMIN');
  }
  await ctx.db.patch(subject._id, {
    status,
    statusReason: reason,
    statusUntil: status === 'suspended' ? until : undefined,
  });
  if (status !== 'active') await standDown(ctx, await volunteerProfileOf(ctx, subject._id));
  await refreshDonorLive(ctx, subject._id);
  await writeAudit(ctx, {
    actor: { profileId: caller.profile._id, role: caller.role },
    isDemo: caller.isDemo,
    action: 'status_changed',
    targetType: 'profile',
    targetId: subject._id,
    reason,
    meta: { from: subject.status, to: status, moderationItemId: itemId },
  });
}

export const decide = adminMutation({
  args: {
    itemId: v.id('moderationItems'),
    decision,
    reason: v.string(),
    suspendDays: v.optional(v.number()),
    /** "Lift the automatic pause" (SCR-A03), where the decision offers it; default on. */
    lift: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const { caller } = ctx;
    const checked = checkReason(args.reason);
    if (!checked.ok) throw validationError(checked.error);
    const reason = checked.value;
    const item = await itemOf(ctx, caller, args.itemId);
    if (item.status !== 'open') throw validationError({ field: 'decision', messageKey: 'admin.alreadyDecided' });

    const subject = item.subjectId ? await ctx.db.get(item.subjectId) : null;
    const request = item.requestId ? await ctx.db.get(item.requestId) : null;
    const autoActions = autoActionsOf(await reportsOf(ctx, item._id));
    const facts = factsOf(caller, subject, request, autoActions);
    if (facts.subjectIsCaller) throw appError('ERR_FORBIDDEN');
    if (!allowedDecisions(facts).includes(args.decision)) {
      throw validationError({ field: 'decision', messageKey: 'admin.decisionUnavailable' });
    }
    const now = Date.now();
    let until: number | undefined;
    if (args.decision === 'suspend') {
      if (!suspendDaysValid(args.suspendDays)) {
        throw validationError({ field: 'suspendDays', messageKey: 'admin.suspendFor' });
      }
      until = now + args.suspendDays * DAY_MS;
    }

    const effects = decisionEffects(args.decision, facts, args.lift ?? true);
    if (subject && effects.status) {
      await setSubjectStatus(ctx, caller, subject, effects.status, reason, until, item._id);
    }
    if (request && effects.hideRequest) {
      if (request.status === 'closed') {
        // Closed already: it keeps its close reason, so the donation prompts still go out (a donor who gave blood
        // is still asked); being hidden is what stops the family reopening it (rules/lifecycle.ts reopenUntil).
        await ctx.db.patch(request._id, { hiddenByModerator: true });
      } else {
        await ctx.db.patch(request._id, { hiddenByModerator: true });
        const settings = await getSettings(ctx);
        await closeRequest(ctx, { request, reason: 'removed', actorRole: caller.role, settings, now });
      }
    }
    if (request && effects.unhideRequest) await ctx.db.patch(request._id, { hiddenByModerator: false });
    if (request && effects.unpauseReveals) await ctx.db.patch(request._id, { revealsFrozen: false });

    await ctx.db.patch(item._id, {
      status: 'decided',
      decision: args.decision,
      decisionReason: reason,
      decidedBy: caller.profile._id,
      decidedAt: now,
    });
    await writeAudit(ctx, {
      actor: { profileId: caller.profile._id, role: caller.role },
      isDemo: caller.isDemo,
      action: 'moderation_decided',
      targetType: 'moderation_item',
      targetId: item._id,
      reason,
      meta: {
        decision: args.decision,
        kind: item.kind,
        subjectId: subject?._id ?? null,
        requestId: request?._id ?? null,
        suspendDays: args.decision === 'suspend' ? (args.suspendDays ?? null) : null,
        accountLifted: effects.status === 'active' && args.decision !== 'restore',
        revealsLifted: effects.unpauseReveals,
      },
    });
    if (subject && effects.notice) {
      await sendAlert(ctx, {
        recipientId: subject._id,
        template: 'NTF-14',
        ...decisionNoticeText(subject.language, effects.notice, reason),
        url:
          request && (effects.notice === 'request_removed' || effects.notice === 'reveals_restored')
            ? `/request/${request._id}`
            : '/account-status',
        androidChannel: 'updates',
        isDemo: subject.isDemo,
      });
    }
    await logEvent(ctx, {
      name: 'moderation_decided',
      isDemo: item.isDemo,
      ...(request ? { requestId: request._id } : {}),
      actorRole: caller.role,
      props: { decision: args.decision as Decision },
    });
    return null;
  },
});
