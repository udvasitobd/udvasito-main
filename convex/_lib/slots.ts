/**
 * Confirmed slots after a "yes" (PRD §5.5–§5.6, specs §6.3 / §6.6): what follows a confirmation (the contact exchange,
 * NTF-04 to the family, the "Still coming?" checks), the request's coverage (`unitsConfirmed`, live ⇄ covered),
 * replacing a confirmed donor who withdrew, was marked "not responding" or stayed silent at "Still coming?" (Q-031),
 * and filling new places after "Need more bags" or a reopen (Q-032).
 */
import { internal } from '../_generated/api';
import type { Doc, Id } from '../_generated/dataModel';
import type { MutationCtx } from '../_generated/server';
import { requesterGetsNumber } from '../rules/limits';
import {
  contactExpiry,
  firstInLine,
  replacementFor,
  stillComingBeforeNeeded,
  stillComingTimes,
  unitsCovered,
  type Replacement,
} from '../rules/responses';
import type { Settings } from '../rules/settings';
import { donorConfirmedText, nowConfirmedText } from './alertText';
import { blockedEitherWay } from './blocks';
import { logEvent } from './events';
import { sendAlert } from './push';
import { requestPlaceNames } from './requestPlace';
import { getSettings } from './settings';
import { endTrip } from './trips';
import { donorNumbersShownToday, grantReveal } from './visibility';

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
  // The check before needed-by carries the needed-by it belongs to: if needed-by moves, it does nothing (Q-032).
  const beforeNeeded = stillComingBeforeNeeded(request.neededBy, settings);
  for (const at of stillComingTimes(now, request, settings)) {
    await ctx.scheduler.runAt(at, internal.lifecycle.stillComingCheck, {
      responseId: response._id,
      at,
      ...(at === beforeNeeded ? { neededBy: request.neededBy } : {}),
    });
  }
  const requester = await ctx.db.get(request.requesterId);
  if (!requester) return;
  const shared = await shareContact(ctx, { request, donor, requester, callMode, now, settings });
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
  await tellFamilyConfirmed(ctx, { request, requester, donor, shared });
}

/**
 * The contact exchange for a confirmed place: the donor always gets the family's number; the family gets the donor's
 * unless they chose "I'll call them" or the day's limit held it back (S-23, Q-036) — nothing while contact details
 * are paused after a report. `familyHadNumber`: the family was already shown this donor's number on a request merged
 * into this one, so S-23 does not hold it back again (Q-076). Returns how the two get in touch.
 */
export async function shareContact(
  ctx: MutationCtx,
  input: {
    request: Doc<'requests'>;
    donor: Doc<'profiles'>;
    requester: Doc<'profiles'>;
    callMode: Doc<'responses'>['callMode'];
    now: number;
    settings: Settings;
    familyHadNumber?: boolean;
  },
): Promise<Doc<'responses'>['callMode']> {
  const { request, donor, requester, callMode, now, settings } = input;
  // S-23: past the day's limit the family is not shown this donor's number; the donor calls them (Q-036).
  const shared =
    callMode === 'mutual' &&
    (input.familyHadNumber === true ||
      requesterGetsNumber(await donorNumbersShownToday(ctx, requester._id, now), settings))
      ? 'mutual'
      : 'donor_calls';
  if (!request.revealsFrozen) {
    const reveal = { requestId: request._id, reason: 'confirmed_slot' as const };
    const expiresAt = contactExpiry(request, now, settings);
    await grantReveal(ctx, { ...reveal, viewer: donor, subject: requester, subjectRole: 'requester', expiresAt });
    if (shared === 'mutual') {
      await grantReveal(ctx, { ...reveal, viewer: requester, subject: donor, subjectRole: 'donor', expiresAt });
    }
    await logEvent(ctx, {
      isDemo: request.isDemo,
      requestId: request._id,
      actorRole: donor.role,
      name: 'contact_shared',
      props: { mode: shared },
    });
  }
  return shared;
}

/** NTF-04 to the family: a donor holds a place on their request (with or without their number, as shared). */
export async function tellFamilyConfirmed(
  ctx: MutationCtx,
  input: {
    request: Doc<'requests'>;
    requester: Doc<'profiles'>;
    donor: Doc<'profiles'>;
    shared: Doc<'responses'>['callMode'];
  },
): Promise<void> {
  const { request, requester, donor, shared } = input;
  await sendAlert(ctx, {
    recipientId: requester._id,
    template: 'NTF-04',
    requestId: request._id,
    ...donorConfirmedText(donor.firstName, shared, requester.language),
    url: `/request/${request._id}`,
    androidChannel: 'updates',
    isDemo: request.isDemo,
  });
}

type InLine = { response: Doc<'responses'>; donor: Doc<'profiles'> };

/** Standby donors who can still move up (an account frozen or closed since the "yes", or a block, is skipped). */
async function standbyInLine(ctx: MutationCtx, request: Doc<'requests'>): Promise<InLine | undefined> {
  const standby = await ctx.db
    .query('responses')
    .withIndex('by_request_state', (q) => q.eq('requestId', request._id).eq('state', 'standby'))
    .collect();
  const ready: InLine[] = [];
  for (const response of standby) {
    const donor = await ctx.db.get(response.donorId);
    if (!donor || donor.status !== 'active' || donor.isDemo !== request.isDemo) continue;
    if (await blockedEitherWay(ctx, donor._id, request.requesterId)) continue;
    ready.push({ response, donor });
  }
  const first = firstInLine(ready.map((r) => r.response));
  return first ? ready.find((r) => r.response._id === first._id) : undefined;
}

/** `next` moves up from standby into a confirmed place: NTF-16 to them, NTF-04 to the family. */
async function promote(
  ctx: MutationCtx,
  request: Doc<'requests'>,
  next: InLine,
  settings: Settings,
  now: number,
): Promise<Doc<'requests'>> {
  await ctx.db.patch(next.response._id, { state: 'confirmed', confirmedAt: now });
  await logEvent(ctx, {
    isDemo: request.isDemo,
    requestId: request._id,
    actorRole: 'system',
    name: 'donor_confirmed',
    props: { from: 'standby' },
  });
  const covered = await syncCoverage(ctx, request);
  await afterConfirmed(ctx, {
    request: covered,
    response: next.response,
    donor: next.donor,
    callMode: next.response.callMode,
    now,
    settings,
    promoted: true,
  });
  return covered;
}

/** The search goes on: the next wave now, or after the last wave the escalation. */
async function searchOn(ctx: MutationCtx, request: Doc<'requests'>, plan: Replacement, backup: boolean) {
  if (plan.kind === 'wave') {
    await ctx.scheduler.runAfter(0, internal.matching.runWave, {
      requestId: request._id,
      wave: plan.wave,
      ...(backup ? { backup: true } : {}),
    });
  } else if (plan.kind === 'escalate') {
    await ctx.scheduler.runAfter(0, internal.matching.escalate, { requestId: request._id });
  }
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
  if (plan.kind === 'promote' && next) await promote(ctx, current, next, settings, now);
  else await searchOn(ctx, current, plan, backup);
  return plan.kind;
}

/**
 * A block between two people (Q-035, Q-037): a confirmed or standby place either holds on the other's open requests is
 * released (`withdrew`, event `donor_withdrew{from, blocked}`); a confirmed place is filled like any drop-out. Nobody
 * is notified of the block itself.
 */
export async function releasePlacesBetween(
  ctx: MutationCtx,
  a: Doc<'profiles'>['_id'],
  b: Doc<'profiles'>['_id'],
  actorRole: string,
): Promise<void> {
  const pairs = [
    [a, b],
    [b, a],
  ] as const;
  for (const [donorId, requesterId] of pairs) {
    for (const state of ['confirmed', 'standby'] as const) {
      const held = await ctx.db
        .query('responses')
        .withIndex('by_donor_state', (q) => q.eq('donorId', donorId).eq('state', state))
        .collect();
      for (const response of held) {
        const request = await ctx.db.get(response.requestId);
        if (!request || request.requesterId !== requesterId || request.status === 'closed') continue;
        await ctx.db.patch(response._id, { state: 'withdrew' });
        await endTrip(ctx, response, 'blocked');
        await logEvent(ctx, {
          name: 'donor_withdrew',
          isDemo: request.isDemo,
          requestId: request._id,
          actorRole,
          props: { from: state, blocked: true },
        });
        if (state === 'confirmed') await replaceDonor(ctx, request, await getSettings(ctx), Date.now(), false);
      }
    }
  }
}

/**
 * The family took over a volunteer's post (Q-080) — `requesterId` is already theirs. Their own answer to it (they may
 * have been alerted before it was theirs) ends, and so does the confirmed or standby place of a donor who blocked them
 * or whom they blocked (Q-035): `withdrew`, event `donor_withdrew{from, own | blocked}`. Standby places go first, so a
 * confirmed place is then filled like any drop-out, never by a blocked donor. Returns whose answers ended: their
 * numbers are not handed over.
 */
export async function releasePlacesOnTakeover(
  ctx: MutationCtx,
  requestId: Id<'requests'>,
  actorRole: string,
): Promise<Set<Id<'profiles'>>> {
  const released = new Set<Id<'profiles'>>();
  const taken = await ctx.db.get(requestId);
  if (!taken || taken.status === 'closed') return released;
  const owner = taken.requesterId;
  for (const state of ['notified', 'opened', 'accepted', 'standby', 'confirmed'] as const) {
    const rows = await ctx.db
      .query('responses')
      .withIndex('by_request_state', (q) => q.eq('requestId', requestId).eq('state', state))
      .collect();
    for (const response of rows) {
      const own = response.donorId === owner;
      const place = state === 'confirmed' || state === 'standby';
      if (!own && !(place && (await blockedEitherWay(ctx, response.donorId, owner)))) continue;
      await ctx.db.patch(response._id, { state: 'withdrew' });
      await endTrip(ctx, response, 'blocked');
      released.add(response.donorId);
      await logEvent(ctx, {
        name: 'donor_withdrew',
        isDemo: taken.isDemo,
        requestId,
        actorRole,
        props: own ? { from: state, own: true } : { from: state, blocked: true },
      });
      const current = await ctx.db.get(requestId);
      if (state === 'confirmed' && current) await replaceDonor(ctx, current, await getSettings(ctx), Date.now(), false);
    }
  }
  return released;
}

/**
 * New places — more bags, or a reopen (Q-032): standby donors move up first (F-402 "auto-promoted when a slot
 * re-opens"), while fewer donors are confirmed than the bags plus the extra place (S-12). Returns the request as it
 * is now.
 */
export async function promoteStandby(
  ctx: MutationCtx,
  request: Doc<'requests'>,
  settings: Settings,
  now: number,
): Promise<Doc<'requests'>> {
  let current = await syncCoverage(ctx, request);
  if (current.status === 'closed') return current;
  const confirmed = await ctx.db
    .query('responses')
    .withIndex('by_request_state', (q) => q.eq('requestId', current._id).eq('state', 'confirmed'))
    .collect();
  for (let count = confirmed.length; count < current.unitsNeeded + settings.extraConfirmedSlots; count++) {
    const next = await standbyInLine(ctx, current);
    if (!next) break;
    current = await promote(ctx, current, next, settings, now);
  }
  return current;
}

/**
 * "Need more bags" (`requests.update`, Q-032): standby donors move up first; a request that was covered and is short
 * now searches on at once — the next wave, or after the last wave the escalation.
 */
export async function moreBagsNeeded(
  ctx: MutationCtx,
  request: Doc<'requests'>,
  wasCovered: boolean,
  settings: Settings,
  now: number,
): Promise<void> {
  const current = await promoteStandby(ctx, request, settings, now);
  if (wasCovered && current.status === 'live')
    await searchOn(ctx, current, replacementFor(current, false, false, settings), false);
}
