/**
 * Closing a request and moving its needed-by (specs §6.2 `close` / `update`, §6.6 `autoClose`; Q-023, Q-032, Q-033).
 * Matching jobs re-check the status before they act, so a closed request sends no further wave. Every close plans
 * "Did the donation happen?" (`_lib/outcomes.ts`).
 */
import { internal } from '../_generated/api';
import type { Doc, Id } from '../_generated/dataModel';
import type { MutationCtx } from '../_generated/server';
import { autoCloseAt } from '../rules/lifecycle';
import type { RequestGroup } from '../rules/request';
import { contactExpiry, stillComingBeforeNeeded, stillComingTimes } from '../rules/responses';
import type { Settings } from '../rules/settings';
import { noLongerNeededText } from './alertText';
import { logEvent } from './events';
import { scheduleOutcomePrompt } from './outcomes';
import { sendAlert } from './push';
import { requestPlaceNames, type Named } from './requestPlace';
import { endTripsOn } from './trips';
import { endHotlineReveals, moveSlotRevealExpiry } from './visibility';
import { countClaim } from './volunteers';

/**
 * `removed`: an admin hid the request (SCR-A03 "Hide request"); donors hear what "No longer needed" tells them.
 * `merged`: a volunteer joined it to another request for the same patient (F-707, Q-076) — its donors moved there
 * first, so nobody is told it is no longer needed.
 */
export type CloseReason = 'fulfilled' | 'not_needed' | 'expired' | 'removed' | 'merged';

/**
 * Who hears NTF-09 when the family closes a request: donors still deciding or on standby; with "No longer needed" also
 * confirmed donors, who may already be on the way and (in "I'll call them" mode) cannot be called off by the family
 * (Q-023). After an auto-close nobody: the requester gets the outcome prompt instead (§6.6, Q-032).
 */
const STILL_WAITING = ['notified', 'opened', 'standby'] as const;
export const TOLD_ON_CLOSE = {
  fulfilled: STILL_WAITING,
  not_needed: [...STILL_WAITING, 'confirmed'],
  removed: [...STILL_WAITING, 'confirmed'],
} as const;

/** NTF-09 "No longer needed" to one donor about `request`, in the donor's language (Q-023). */
export async function tellNoLongerNeeded(
  ctx: MutationCtx,
  input: {
    request: Doc<'requests'>;
    bloodGroup: Exclude<RequestGroup, 'not_sure'>;
    names: { place: Named; area: Named };
    donorId: Id<'profiles'>;
    reason: 'fulfilled' | 'not_needed';
  },
): Promise<void> {
  const { request, names } = input;
  const donor = await ctx.db.get(input.donorId);
  if (!donor) return;
  const place = names.place[donor.language] || names.area[donor.language];
  await sendAlert(ctx, {
    recipientId: donor._id,
    template: 'NTF-09',
    requestId: request._id,
    ...noLongerNeededText(input.bloodGroup, place, input.reason, donor.language),
    url: `/alerts/${request._id}`,
    androidChannel: 'updates',
    isDemo: request.isDemo,
  });
}

/**
 * Closes an open request; contact details stay visible S-18 days from now (never longer than they already were), and
 * the outcome prompt is planned (S-19, Q-033).
 */
export async function closeRequest(
  ctx: MutationCtx,
  input: { request: Doc<'requests'>; reason: CloseReason; actorRole: string; settings: Settings; now: number },
): Promise<void> {
  const { request, reason, settings, now } = input;
  await ctx.db.patch(request._id, { status: 'closed', closeReason: reason, closedAt: now, nextWaveAt: undefined });
  await moveSlotRevealExpiry(ctx, {
    requestId: request._id,
    expiresAt: contactExpiry({ neededBy: request.neededBy, closedAt: now }, now, settings),
    now,
    direction: 'earlier',
  });
  await endHotlineReveals(ctx, request._id, now);
  await endTripsOn(ctx, request._id);
  await countClaim(ctx, request.claimedByVolunteerId, -1);

  if (reason !== 'expired' && reason !== 'merged' && request.bloodGroup !== 'not_sure') {
    const bloodGroup = request.bloodGroup;
    const names = await requestPlaceNames(ctx, request);
    for (const state of TOLD_ON_CLOSE[reason]) {
      const waiting = await ctx.db
        .query('responses')
        .withIndex('by_request_state', (q) => q.eq('requestId', request._id).eq('state', state))
        .collect();
      for (const response of waiting) {
        await tellNoLongerNeeded(ctx, {
          request,
          bloodGroup,
          names,
          donorId: response.donorId,
          reason: reason === 'removed' ? 'not_needed' : reason,
        });
      }
    }
  }

  await scheduleOutcomePrompt(ctx, { ...request, closeReason: reason }, now, settings);
  await logEvent(ctx, {
    name: 'request_closed',
    isDemo: request.isDemo,
    requestId: request._id,
    actorRole: input.actorRole,
    props: { reason },
  });
}

/**
 * Needed-by moved (`requests.update`, Q-032): auto-close follows it (a later time: the job already waiting moves itself
 * on; an earlier one gets its own job), contact details stay visible until the new auto-close + S-18, and each
 * confirmed donor's "Still coming?" check before needed-by moves with it (the old one then does nothing).
 */
export async function neededByMoved(
  ctx: MutationCtx,
  input: { before: Doc<'requests'>; after: Doc<'requests'>; settings: Settings; now: number },
): Promise<void> {
  const { before, after, settings, now } = input;
  const closesAt = autoCloseAt(after.neededBy, settings);
  if (closesAt < autoCloseAt(before.neededBy, settings)) {
    await ctx.scheduler.runAt(closesAt, internal.lifecycle.autoClose, { requestId: after._id });
  }
  await moveSlotRevealExpiry(ctx, {
    requestId: after._id,
    expiresAt: contactExpiry(after, now, settings),
    now,
    direction: 'later',
  });

  const confirmed = await ctx.db
    .query('responses')
    .withIndex('by_request_state', (q) => q.eq('requestId', after._id).eq('state', 'confirmed'))
    .collect();
  await scheduleBeforeNeededChecks(ctx, after, confirmed, settings, now);
}

/**
 * The "Still coming?" check before `request`'s needed-by, for confirmed donors whose schedule includes it (S-15c): after
 * needed-by moved, or when donors joined from a merged request (Q-076). An earlier check for another needed-by then
 * does nothing.
 */
export async function scheduleBeforeNeededChecks(
  ctx: MutationCtx,
  request: Doc<'requests'>,
  confirmed: Doc<'responses'>[],
  settings: Settings,
  now: number,
): Promise<void> {
  const at = stillComingBeforeNeeded(request.neededBy, settings);
  if (at <= now) return;
  for (const response of confirmed) {
    if (!stillComingTimes(response.confirmedAt ?? now, request, settings).includes(at)) continue;
    await ctx.scheduler.runAt(at, internal.lifecycle.stillComingCheck, {
      responseId: response._id,
      at,
      neededBy: request.neededBy,
    });
  }
}
