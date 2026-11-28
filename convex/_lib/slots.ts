/**
 * Confirmed slots after a "yes" (PRD §5.5–§5.6, specs §6.3 / §6.6): what follows a confirmation (the contact exchange,
 * NTF-04 to the family, the "Still coming?" checks), the request's coverage (`unitsConfirmed`, live ⇄ covered), and
 * replacing a confirmed donor who withdrew, was marked "not responding" or stayed silent at "Still coming?" (Q-031).
 */
import { internal } from '../_generated/api';
import type { Doc } from '../_generated/dataModel';
import type { MutationCtx } from '../_generated/server';
import {
  contactExpiry,
  firstInLine,
  replacementFor,
  stillComingTimes,
  unitsCovered,
  type Replacement,
} from '../rules/responses';
import type { Settings } from '../rules/settings';
import { donorConfirmedText, nowConfirmedText } from './alertText';
import { logEvent } from './events';
import { sendAlert } from './push';
import { requestPlaceNames } from './requestPlace';
import { grantReveal } from './visibility';

/**
 * `unitsConfirmed` (never counting the extra slot) and live ⇄ covered from the confirmed responses (PRD §5.6: covered
 * when enough donors are confirmed; back to live when one drops out and nobody takes the place). Returns the request
 * as it is now; a closed request is left alone.
 */
export async function syncCoverage(ctx: MutationCtx, request: Doc<'requests'>): Promise<Doc<'requests'>> {
  if (request.status === 'closed') return request;
  const confirmed = await ctx.db
    .query('responses')
    .withIndex('by_request_state', (q) => q.eq('requestId', request._id).eq('state', 'confirmed'))
    .collect();
  const unitsConfirmed = unitsCovered(confirmed.length, request.unitsNeeded);
  const status = unitsConfirmed >= request.unitsNeeded ? ('covered' as const) : ('live' as const);
  if (unitsConfirmed === request.unitsConfirmed && status === request.status) return request;
  await ctx.db.patch(request._id, { unitsConfirmed, status });
  return { ...request, unitsConfirmed, status };
}

/**
 * After a donor's slot became `confirmed` (their own "yes", or moving up from standby): the "Still coming?" checks
 * (S-15 / S-15c), the contact exchange — the donor always gets the family's number, the family gets the donor's
 * unless they chose "I'll call them" (none while contact details are paused after a report) — NTF-16 to a donor who
 * moved up, and NTF-04 to the family.
 */
export async function afterConfirmed(
  ctx: MutationCtx,
  input: {
    request: Doc<'requests'>;
    response: Doc<'responses'>;
    donor: Doc<'profiles'>;
    callMode: Doc<'responses'>['callMode'];
    now: number;
    settings: Settings;
    promoted: boolean;
  },
): Promise<void> {
  const { request, response, donor, callMode, now, settings } = input;
  for (const at of stillComingTimes(now, request, settings)) {
    await ctx.scheduler.runAt(at, internal.lifecycle.stillComingCheck, { responseId: response._id, at });
  }
  const requester = await ctx.db.get(request.requesterId);
  if (!requester) return;
  if (!request.revealsFrozen) {
    const reveal = { requestId: request._id, reason: 'confirmed_slot' as const };
    const expiresAt = contactExpiry(request, now, settings);
    await grantReveal(ctx, { ...reveal, viewer: donor, subject: requester, subjectRole: 'requester', expiresAt });
    if (callMode === 'mutual') {
      await grantReveal(ctx, { ...reveal, viewer: requester, subject: donor, subjectRole: 'donor', expiresAt });
    }
    await logEvent(ctx, {
      isDemo: request.isDemo,
      requestId: request._id,
      actorRole: donor.role,
      name: 'contact_shared',
      props: { mode: callMode },
    });
  }
  if (input.promoted) {
    const { place } = await requestPlaceNames(ctx, request);
    await sendAlert(ctx, {
      recipientId: donor._id,
      template: 'NTF-16',
      requestId: request._id,
      ...nowConfirmedText(request.bloodGroup, place[donor.language], donor.language),
      url: `/alerts/${request._id}`,
      androidChannel: 'blood-requests',
      isDemo: request.isDemo,
    });
  }
  await sendAlert(ctx, {
    recipientId: requester._id,
    template: 'NTF-04',
    requestId: request._id,
    ...donorConfirmedText(donor.firstName, callMode, requester.language),
    url: `/request/${request._id}`,
    androidChannel: 'updates',
    isDemo: request.isDemo,
  });
}

/** Standby donors who can still move up (an account frozen or closed since the "yes" is skipped). */
async function standbyInLine(ctx: MutationCtx, request: Doc<'requests'>) {
  const standby = await ctx.db
    .query('responses')
    .withIndex('by_request_state', (q) => q.eq('requestId', request._id).eq('state', 'standby'))
    .collect();
  const ready: { response: Doc<'responses'>; donor: Doc<'profiles'> }[] = [];
  for (const response of standby) {
    const donor = await ctx.db.get(response.donorId);
    if (donor && donor.status === 'active' && donor.isDemo === request.isDemo) ready.push({ response, donor });
  }
  const first = firstInLine(ready.map((r) => r.response));
  return first ? ready.find((r) => r.response._id === first._id) : undefined;
}

/**
 * Replaces a confirmed donor who dropped out, after their response changed (Q-031): the first standby donor moves up
 * (NTF-16 to them, NTF-04 to the family); else, while the request searches, the next wave runs now; after the last
 * wave, the escalation. `backup` = silence at "Still coming?" (that donor stays confirmed), so a covered request also
 * gets the next wave.
 */
export async function replaceDonor(
  ctx: MutationCtx,
  request: Doc<'requests'>,
  settings: Settings,
  now: number,
  backup: boolean,
): Promise<Replacement['kind']> {
  const current = await syncCoverage(ctx, request);
  const next = current.status === 'closed' ? undefined : await standbyInLine(ctx, current);
  const plan = replacementFor(current, next !== undefined, backup, settings);
  if (plan.kind === 'promote' && next) {
    await ctx.db.patch(next.response._id, { state: 'confirmed', confirmedAt: now });
    await logEvent(ctx, {
      isDemo: current.isDemo,
      requestId: current._id,
      actorRole: 'system',
      name: 'donor_confirmed',
      props: { from: 'standby' },
    });
    const covered = await syncCoverage(ctx, current);
    await afterConfirmed(ctx, {
      request: covered,
      response: next.response,
      donor: next.donor,
      callMode: next.response.callMode,
      now,
      settings,
      promoted: true,
    });
  } else if (plan.kind === 'wave') {
    await ctx.scheduler.runAfter(0, internal.matching.runWave, {
      requestId: current._id,
      wave: plan.wave,
      ...(backup ? { backup: true } : {}),
    });
  } else if (plan.kind === 'escalate') {
    await ctx.scheduler.runAfter(0, internal.matching.escalate, { requestId: current._id });
  }
  return plan.kind;
}
