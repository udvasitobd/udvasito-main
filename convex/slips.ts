/**
 * Slip checks (SCR-V04, F-706, US-V05, Q-081): volunteers look at the hospital slip a family attached and grant the
 * "verified" badge — or say they can't verify it, with a reason the family sees. Manual only: no AI reads a slip
 * (PRD §6). The photo is never a public link: the app fetches it from `GET /slip/<requestId>` (http.ts), which asks
 * `openForView` here who may see it. Not found while `features.slips` is off.
 */
import { v } from 'convex/values';

import type { Doc, Id } from './_generated/dataModel';
import { internalMutation } from './_generated/server';
import { writeAudit } from './_lib/audit';
import { hasRole, loadCaller, volunteerMutation, volunteerQuery } from './_lib/auth';
import { appError, validationError } from './_lib/errors';
import { logEvent } from './_lib/events';
import { requestPlaceNames } from './_lib/requestPlace';
import { getSetting } from './_lib/settings';
import { boardDistricts, caseRequest, volunteerProfileOf } from './_lib/volunteers';
import { slipReviewBlocker } from './rules/slips';
import { checkReason } from './rules/validation';

const reviewable = (request: Doc<'requests'>, reviewerId: Id<'profiles'>) =>
  !request.hiddenByModerator &&
  slipReviewBlocker(
    {
      ...request,
      hasPhoto: request.slipFileId !== undefined,
      createdByVolunteerId: request.createdByVolunteerId ?? null,
    },
    reviewerId,
  ) === null;

/**
 * `slips.queue` (SCR-V04): the slips waiting for a check on open requests in the districts the volunteer's board
 * covers — every district for an admin — oldest photo first; never the caller's own request. Request basics only:
 * no name, no number, no photo. Empty while `features.slips` is off, and for a frozen account (it checks nothing).
 */
export const queue = volunteerQuery({
  args: {},
  handler: async (ctx) => {
    const { caller } = ctx;
    if (!(await getSetting(ctx, 'features')).slips) return [];
    const own = await volunteerProfileOf(ctx, caller.profile._id);
    const volunteer = own?.status === 'approved' ? own : null;
    const admin = hasRole(caller.role, 'admin');
    if (!admin && !volunteer) throw appError('ERR_FORBIDDEN');
    if (caller.profile.status !== 'active') return [];
    const districts = admin || !volunteer ? null : await boardDistricts(ctx, volunteer);
    const waiting: Doc<'requests'>[] = [];
    for (const status of ['live', 'covered'] as const) {
      for (const districtId of districts ?? [null]) {
        const rows = await ctx.db
          .query('requests')
          .withIndex('by_slip', (q) => {
            const open = q.eq('isDemo', caller.isDemo).eq('slipStatus', 'pending').eq('status', status);
            return districtId === null ? open : open.eq('districtId', districtId);
          })
          .collect();
        waiting.push(...rows.filter((request) => reviewable(request, caller.profile._id)));
      }
    }
    const items = [];
    for (const request of waiting) {
      const file = request.slipFileId ? await ctx.db.system.get(request.slipFileId) : null;
      if (!file) continue;
      const names = await requestPlaceNames(ctx, request);
      items.push({
        requestId: request._id,
        status: request.status,
        bloodGroup: request.bloodGroup,
        component: request.component,
        unitsNeeded: request.unitsNeeded,
        neededBy: request.neededBy,
        place: names.place,
        area: names.area,
        /** When the photo arrived — the queue is oldest first. */
        sentAt: file._creationTime,
      });
    }
    return items.sort((a, b) => a.sentAt - b.sentAt);
  },
});

/**
 * `slips.review` (SCR-V03 item 5, SCR-V04): "Looks genuine — verify" gives the request the verified badge
 * (`verifiedBadge` — donors who take verified requests only are asked from the next wave on); "Can't verify" needs a
 * reason (VAL-18) that the family sees on SCR-M03, and they may send a new photo. A waiting slip of an open request
 * the volunteer may work on (`caseRequest`), never on their own request. Audited (`slip_reviewed`, no text kept in
 * the log) and counted (`slip_reviewed{result}`).
 */
export const review = volunteerMutation({
  args: {
    requestId: v.id('requests'),
    decision: v.union(v.literal('approve'), v.literal('reject')),
    reason: v.optional(v.string()),
  },
  handler: async (ctx, { requestId, decision, reason }) => {
    const { caller } = ctx;
    if (!(await getSetting(ctx, 'features')).slips) throw appError('ERR_NOT_FOUND');
    const { request } = await caseRequest(ctx, requestId, caller);
    const blocker = slipReviewBlocker(
      {
        ...request,
        hasPhoto: request.slipFileId !== undefined,
        createdByVolunteerId: request.createdByVolunteerId ?? null,
      },
      caller.profile._id,
    );
    if (blocker) throw appError(blocker);
    const result = decision === 'approve' ? ('approved' as const) : ('rejected' as const);
    if (result === 'approved') {
      await ctx.db.patch(request._id, {
        slipStatus: 'approved',
        verifiedBadge: true,
        slipReviewedBy: caller.profile._id,
        slipReviewReason: undefined,
      });
    } else {
      const checked = checkReason(reason ?? '');
      if (!checked.ok) throw validationError(checked.error);
      await ctx.db.patch(request._id, {
        slipStatus: 'rejected',
        slipReviewedBy: caller.profile._id,
        slipReviewReason: checked.value,
      });
    }
    await writeAudit(ctx, {
      actor: { profileId: caller.profile._id, role: caller.role },
      isDemo: caller.isDemo,
      action: 'slip_reviewed',
      targetType: 'request',
      targetId: request._id,
      meta: { result },
    });
    await logEvent(ctx, {
      name: 'slip_reviewed',
      isDemo: caller.isDemo,
      requestId: request._id,
      actorRole: caller.role,
      props: { result },
    });
    return null;
  },
});

/**
 * Who may see a slip photo (`GET /slip/<requestId>`, specs §6.5): its family; a volunteer whose board covers the
 * request (`caseRequest` — not while it is hidden by a moderator); an admin, also while it is hidden (moderation).
 * Anyone but the family needs an active account (else 403) and the volunteer role, and gets the same "not found"
 * for a missing request, no slip, the switch off or a request outside their board — never a hint whether a slip
 * exists. Their view is audited (`slip_viewed`). Returns the stored file; the route sends its bytes. Errors are the
 * usual codes, which the route turns into 401 / 403 / 404.
 */
export const openForView = internalMutation({
  args: { requestId: v.string() },
  handler: async (ctx, args): Promise<{ fileId: Id<'_storage'> }> => {
    const caller = await loadCaller(ctx, { role: 'member' }, 'query');
    const requestId = ctx.db.normalizeId('requests', args.requestId);
    const request = requestId ? await ctx.db.get(requestId) : null;
    const family = request !== null && request.requesterId === caller.profile._id;
    if (!family) {
      if (caller.profile.status !== 'active') throw appError('ERR_FROZEN');
      if (!hasRole(caller.role, 'volunteer')) throw appError('ERR_NOT_FOUND');
    }
    if (!request || request.isDemo !== caller.isDemo || request.slipFileId === undefined)
      throw appError('ERR_NOT_FOUND');
    if (!(await getSetting(ctx, 'features')).slips) throw appError('ERR_NOT_FOUND');
    const fileId = request.slipFileId;
    if (family) return { fileId };
    if (!hasRole(caller.role, 'admin')) {
      // Not on this volunteer's board, or not an approved volunteer: the same "not found".
      await caseRequest(ctx, request._id, caller).catch(() => {
        throw appError('ERR_NOT_FOUND');
      });
    }
    await writeAudit(ctx, {
      actor: { profileId: caller.profile._id, role: caller.role },
      isDemo: caller.isDemo,
      action: 'slip_viewed',
      targetType: 'request',
      targetId: request._id,
    });
    return { fileId };
  },
});
