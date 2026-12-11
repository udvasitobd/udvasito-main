/**
 * A donor's side of a request — specs §6.3, SCR-D03 / SCR-D04: the inbox, opening an alert, the request as a donor
 * sees it, and the answer (accept / decline). Before confirmation a donor sees the group, component, place, area,
 * distance, time, note (phone numbers masked) and badges — never a phone number, the requester's name or the
 * patient's name. A confirmed donor also gets the requester's first name and contact number (through
 * `_lib/visibility.ts`), the patient's name and ward.
 *
 * After a confirmation: "Still coming?" answers and "I can't make it anymore" (P2, PRD §5.5) — the place goes to the
 * first standby donor or the search runs again (`_lib/slots.ts`). Afterwards "Did the donation happen?" (SCR-M09,
 * F-502, Q-033): `recordOutcome` from the family or the donor, `outcomeView` for the screen, `pendingOutcomes` for
 * Home — none of them return a phone number. Report & block and the offline outbox come later.
 */
import { v } from 'convex/values';

import type { Doc, Id } from './_generated/dataModel';
import type { QueryCtx } from './_generated/server';
import { roundKm } from './_lib/alertText';
import { donorMutation, donorQuery, memberMutation, memberQuery, type DonorMutationCtx } from './_lib/auth';
import { blockedEitherWay } from './_lib/blocks';
import { donorLive, donorProfileOf, isLiveNow } from './_lib/donors';
import { followMerges } from './_lib/duplicates';
import { appError, validationError } from './_lib/errors';
import { logEvent, type EventProps } from './_lib/events';
import { outcomeTargets, requesterOwesAnswer } from './_lib/outcomes';
import { heldByVolunteer, trackRecord, volunteerPosted } from './_lib/requestFacts';
import { requestPlaceNames, type Named } from './_lib/requestPlace';
import { getSettings } from './_lib/settings';
import { linkedPost, ownLinked, publicFacts, type PublicFacts } from './_lib/sharedLinks';
import { afterConfirmed, replaceDonor, syncCoverage } from './_lib/slots';
import { endTrip } from './_lib/trips';
import { requestContactFor } from './_lib/visibility';
import { scrubText } from '../src/lib/scrub';
import type { NotLiveReason } from './rules/donor';
import { computeEligibility, type DonationHistory } from './rules/eligibility';
import { canChangeOutcome, donationDateFits, hasOutcomeToGive, isFinal, silentNoShow } from './rules/outcomes';
import { distanceKm } from './rules/places';
import type { Settings } from './rules/settings';
import { checkClientId } from './rules/request';
import {
  canAnswer,
  laterDonation,
  slotFor,
  stillComingOpen,
  whyNotEligible,
  withNoShow,
  type NotEligible,
} from './rules/responses';
import { dhakaDate } from './rules/time';
import { checkLastDonation, type Checked } from './rules/validation';
import { callMode } from './schema';

/** SCR-D03 lists these states; declined, withdrew and not_responding drop out of the list. */
const LISTED = ['notified', 'opened', 'accepted', 'confirmed', 'standby'] as const;
type ListedState = (typeof LISTED)[number];

export type InboxItem = {
  requestId: Id<'requests'>;
  state: ListedState;
  notifiedAt: number;
  bloodGroup: Doc<'requests'>['bloodGroup'];
  component: Doc<'requests'>['component'];
  urgency: Doc<'requests'>['urgency'];
  place: Named;
  area: Named;
  /** From the donor's thana centre to the hospital; null when the donor profile is gone. */
  km: number | null;
  neededBy: number;
  verified: boolean;
  /** Closed, or removed by a moderator: shown greyed as "No longer needed". */
  closed: boolean;
};

const newestFirst = (a: InboxItem, b: InboxItem) => b.notifiedAt - a.notifiedAt;

/**
 * `responses.inbox` — Needs your answer (notified / opened), You said yes (accepted / confirmed / standby), Earlier
 * (any of those on a request that is no longer needed); newest first. A member who is not a donor gets empty lists.
 * A request a moderator removed is left out: it cannot be opened any more (`visibleRequest`).
 */
export const inbox = memberQuery({
  args: {},
  handler: async (ctx) => {
    const me = ctx.caller.profile;
    const rows: Doc<'responses'>[] = [];
    for (const state of LISTED) {
      rows.push(
        ...(await ctx.db
          .query('responses')
          .withIndex('by_donor_state', (q) => q.eq('donorId', me._id).eq('state', state))
          .collect()),
      );
    }
    const donor = await donorProfileOf(ctx, me._id);
    const home = donor ? await ctx.db.get(donor.upazilaId) : null;

    const needsAnswer: InboxItem[] = [];
    const saidYes: InboxItem[] = [];
    const earlier: InboxItem[] = [];
    for (const response of rows) {
      if (response.isDemo !== me.isDemo) continue;
      const request = await ctx.db.get(response.requestId);
      if (!request || request.isDemo !== me.isDemo || request.hiddenByModerator) continue;
      const { place, area } = await requestPlaceNames(ctx, request);
      const item: InboxItem = {
        requestId: request._id,
        state: response.state as ListedState,
        notifiedAt: response.notifiedAt,
        bloodGroup: request.bloodGroup,
        component: request.component,
        urgency: request.urgency,
        place,
        area,
        km: home ? roundKm(distanceKm(home, { lat: request.approxLat, lng: request.approxLng })) : null,
        neededBy: request.neededBy,
        verified: request.verifiedBadge,
        closed: request.status === 'closed',
      };
      if (item.closed) earlier.push(item);
      else if (item.state === 'notified' || item.state === 'opened') needsAnswer.push(item);
      else saidYes.push(item);
    }
    return {
      needsAnswer: needsAnswer.sort(newestFirst),
      saidYes: saidYes.sort(newestFirst),
      earlier: earlier.sort(newestFirst),
    };
  },
});

/**
 * `responses.markOpened` — the donor opened the request (from a push or from the inbox): `notified` → `opened` once,
 * with a `notification_opened` event, and this request's alerts to the donor get `openedAt` — and so does the tapped
 * one, which may be about a request since merged into this one (Q-076).
 */
export const markOpened = donorMutation({
  args: { requestId: v.id('requests'), notificationId: v.optional(v.id('notifications')) },
  handler: async (ctx, { requestId, notificationId }) => {
    const response = await ctx.db
      .query('responses')
      .withIndex('by_request_donor', (q) => q.eq('requestId', requestId).eq('donorProfileId', ctx.donor._id))
      .first();
    const tapped = notificationId ? await ctx.db.get(notificationId) : null;
    if (!response && !tapped) return null;
    const now = Date.now();
    if (response?.state === 'notified') {
      await ctx.db.patch(response._id, { state: 'opened', openedAt: now });
      await logEvent(ctx, {
        name: 'notification_opened',
        isDemo: response.isDemo,
        requestId,
        props: { wave: response.wave, fromPush: notificationId !== undefined },
      });
    }
    const alerts = response
      ? await ctx.db
          .query('notifications')
          .withIndex('by_request', (q) => q.eq('requestId', requestId))
          .collect()
      : [];
    const seen = new Set<string>();
    for (const alert of tapped ? [...alerts, tapped] : alerts) {
      if (seen.has(alert._id)) continue;
      seen.add(alert._id);
      if (alert.recipientId === ctx.caller.profile._id && alert.openedAt === undefined)
        await ctx.db.patch(alert._id, { openedAt: now });
    }
    return null;
  },
});

function must<T>(result: Checked<T>): T {
  if (!result.ok) throw validationError(result.error);
  return result.value;
}

/** My response to this request (by index), or ERR_NOT_FOUND: only alerted donors see a request this way. */
export async function myResponse(ctx: QueryCtx, requestId: Id<'requests'>, donorProfileId: Id<'donorProfiles'>) {
  const response = await ctx.db
    .query('responses')
    .withIndex('by_request_donor', (q) => q.eq('requestId', requestId).eq('donorProfileId', donorProfileId))
    .first();
  if (!response) throw appError('ERR_NOT_FOUND');
  return response;
}

/** The request, unless it is gone, removed by a moderator or from the other area (practice / real). */
export async function visibleRequest(ctx: QueryCtx, requestId: Id<'requests'>, isDemo: boolean) {
  const request = await ctx.db.get(requestId);
  if (!request || request.isDemo !== isDemo || request.hiddenByModerator) throw appError('ERR_NOT_FOUND');
  return request;
}

/**
 * `responses.getForDonor` 📞 (SCR-D04). The requester's number only for a confirmed donor with a live reveal, and
 * not while contact details are paused after a report.
 */
export const getForDonor = donorQuery({
  args: { requestId: v.id('requests') },
  handler: async (ctx, args) => {
    // A request merged into another (Q-076): the donor's answer moved there, so the alert shows that one.
    const posted = await ctx.db.get(args.requestId);
    const requestId = (posted && (await followMerges(ctx, posted)))?._id ?? args.requestId;
    const response = await myResponse(ctx, requestId, ctx.donor._id);
    const request = await visibleRequest(ctx, requestId, ctx.caller.profile.isDemo);
    const now = Date.now();
    const [requester, names, home] = await Promise.all([
      ctx.db.get(request.requesterId),
      requestPlaceNames(ctx, request),
      ctx.db.get(ctx.donor.upazilaId),
    ]);
    const point = { lat: request.approxLat, lng: request.approxLng };
    const confirmed = response.state === 'confirmed';
    const phone = confirmed ? await requestContactFor(ctx, ctx.caller.profile, request, now) : undefined;
    return {
      request: {
        requestId: request._id,
        status: request.status,
        closed: request.status === 'closed',
        bloodGroup: request.bloodGroup,
        component: request.component,
        isDengue: request.isDengue,
        unitsNeeded: request.unitsNeeded,
        neededBy: request.neededBy,
        urgency: request.urgency,
        verified: request.verifiedBadge,
        phoneVerified: request.contactPhoneVerified,
        volunteerPosted: volunteerPosted(request),
        note: request.note ? scrubText(request.note) : null,
        place: names.place,
        area: names.area,
        km: home ? roundKm(distanceKm(home, point)) : null,
        /** Directions open at a listed hospital's own point; a typed place is searched by its name. */
        directionsTo: request.hospitalId ? point : null,
      },
      myResponse: {
        responseId: response._id,
        state: response.state,
        callMode: response.callMode,
        declineReason: response.declineReason ?? null,
        /** NTF-08 asked "Still coming?" and it is not answered yet (SCR-D04's prompt card). */
        stillComingAsked: confirmed && request.status !== 'closed' && stillComingOpen(response),
      },
      /** Shows CMP-PracticeBadge (specs §1.9). */
      practice: request.isDemo,
      /** The donor's saved choice, to pre-set "Share numbers" / "I'll call them". */
      defaultCallMode: ctx.donor.callMode,
      // A volunteer's post not taken over yet (Q-080): the number is the family's, so no volunteer name or record.
      requester:
        confirmed && requester
          ? { firstName: heldByVolunteer(request) ? null : requester.firstName, phone: phone ?? null }
          : null,
      /** Who "Report a problem" is about (SCR-C01). */
      requesterId: request.requesterId,
      /** A block either way (Q-035): SCR-D04's ERR_BLOCKED state, no answers. */
      blocked: await blockedEitherWay(ctx, ctx.caller.profile._id, request.requesterId),
      patientName: confirmed ? (request.patientName ?? null) : null,
      ward: confirmed ? (request.ward ?? null) : null,
      trackRecord: requester && !heldByVolunteer(request) ? await trackRecord(ctx, requester) : null,
      contactsPaused: request.revealsFrozen,
    };
  },
});

function notEligibleParams(why: NotEligible): Record<string, string | number> {
  if (why.reason === 'cooldown') return { reason: why.reason, date: dhakaDate(why.date) };
  if (why.reason === 'age') return { reason: why.reason, min: why.min, max: why.max };
  return { reason: why.reason };
}

const historyOf = (donor: Doc<'donorProfiles'>): DonationHistory => ({
  gender: donor.gender,
  neverDonated: donor.neverDonated,
  ...(donor.lastDonationDate !== undefined ? { lastDonationDate: donor.lastDonationDate } : {}),
  ...(donor.lastDonationType !== undefined ? { lastDonationType: donor.lastDonationType } : {}),
});

/**
 * `responses.accept` 🔁 — one transaction (Convex mutations are serialisable, so two donors can never take the same
 * slot): re-check the rules; confirmed while fewer than units + S-12 are confirmed, else standby. A confirmed donor
 * gets the requester's number; the requester gets the donor's number unless the donor chose "I'll call them".
 */
export const accept = donorMutation({
  args: { requestId: v.id('requests'), clientId: v.string(), selfCheck: v.literal(true), callMode },
  handler: async (ctx, args) => {
    const clientId = must(checkClientId(args.clientId));
    const response = await myResponse(ctx, args.requestId, ctx.donor._id);
    const request = await visibleRequest(ctx, args.requestId, ctx.caller.profile.isDemo);
    return await acceptAnswer(ctx, { response, request, clientId, callMode: args.callMode, viaLink: false });
  },
});

type CallMode = Doc<'responses'>['callMode'];

/**
 * The "yes" itself, shared by `accept` and `acceptFromLink`: re-checks the rules, takes a confirmed place or standby
 * (one transaction — two donors can never take the same place), shares contact details on a confirmed place.
 */
async function acceptAnswer(
  ctx: DonorMutationCtx,
  input: {
    response: Doc<'responses'>;
    request: Doc<'requests'>;
    clientId: string;
    callMode: CallMode;
    viaLink: boolean;
  },
): Promise<{ state: 'confirmed' | 'standby'; contactsPaused: boolean }> {
  const { response, request, clientId, callMode } = input;
  const { donor } = ctx;
  const profile = ctx.caller.profile;
  // A retry of the same tap returns what the first one decided.
  if (response.acceptClientId === clientId && (response.state === 'confirmed' || response.state === 'standby')) {
    return { state: response.state, contactsPaused: request.revealsFrozen };
  }
  if (!canAnswer(response.state)) throw appError('ERR_ALREADY_RESPONDED');
  if (request.status === 'closed') throw appError('ERR_REQUEST_CLOSED');
  if (await blockedEitherWay(ctx, profile._id, request.requesterId)) throw appError('ERR_BLOCKED');

  const settings = await getSettings(ctx);
  const now = Date.now();
  const why = whyNotEligible(eligibilityFacts(profile, donor, now, settings), request, now, settings);
  if (why) throw appError('ERR_NOT_ELIGIBLE', notEligibleParams(why));

  const confirmedSoFar = await ctx.db
    .query('responses')
    .withIndex('by_request_state', (q) => q.eq('requestId', request._id).eq('state', 'confirmed'))
    .collect();
  const state = slotFor(confirmedSoFar.length, request.unitsNeeded, settings);
  await ctx.db.patch(response._id, {
    state,
    acceptedAt: now,
    acceptClientId: clientId,
    callMode,
    ...(state === 'confirmed' ? { confirmedAt: now } : {}),
    ...(response.openedAt === undefined ? { openedAt: now } : {}),
  });
  await ctx.db.patch(donor._id, { selfCheckAt: now });
  const base = { isDemo: request.isDemo, requestId: request._id, actorRole: profile.role };
  const props: EventProps = input.viaLink ? { wave: response.wave, viaLink: true } : { wave: response.wave };
  await logEvent(ctx, { ...base, name: 'donor_accepted', props });
  if (state === 'standby') {
    await logEvent(ctx, { ...base, name: 'donor_standby' });
    return { state, contactsPaused: request.revealsFrozen };
  }

  // Covered: no further waves; the request stays open until the family closes it.
  const covered = await syncCoverage(ctx, request);
  await logEvent(ctx, { ...base, name: 'donor_confirmed' });
  await afterConfirmed(ctx, { request: covered, response, donor: profile, callMode, now, settings, promoted: false });
  return { state, contactsPaused: request.revealsFrozen };
}

/** What the eligibility rules read about a donor right now. */
function eligibilityFacts(profile: Doc<'profiles'>, donor: Doc<'donorProfiles'>, now: number, settings: Settings) {
  return {
    ...historyOf(donor),
    live: isLiveNow(profile, donor, now, settings),
    bloodGroup: donor.bloodGroup,
    plateletOptIn: donor.plateletOptIn,
    dateOfBirth: profile.dateOfBirth,
  };
}

/** What "I can help" on a shared link (`/help/<slug>`) shows before the self-check (Q-077). */
export type LinkCheck =
  | { kind: 'own'; requestId: Id<'requests'> }
  | { kind: 'closed' }
  | { kind: 'blocked' }
  | { kind: 'noDonor'; bloodGroup: Exclude<Doc<'requests'>['bloodGroup'], 'not_sure'> | null }
  | { kind: 'answered'; requestId: Id<'requests'> }
  | { kind: 'notEligible'; params: Record<string, string | number>; notLiveReasons: NotLiveReason[] }
  | { kind: 'ready'; defaultCallMode: CallMode; facts: PublicFacts };

/**
 * `responses.linkCheck` (F-1002, Q-077) — whether the signed-in member may say "I can help" to the request behind a
 * shared link, and if not, why: it is their own request (or theirs was merged into it), it is closed, one of them
 * blocked the other, the group is "Not sure", they are not a donor yet (with the group the request needs, for donor
 * setup), it already alerted them, or the donation rules say no now. Reads only: the answer row is written by `acceptFromLink`, so a visit never shrinks the next wave.
 */
export const linkCheck = memberQuery({
  args: { slug: v.string() },
  handler: async (ctx, { slug }): Promise<LinkCheck> => {
    const profile = ctx.caller.profile;
    const link = await linkedPost(ctx, slug, profile.isDemo, 'sharedLinks');
    const own = ownLinked(link, profile._id);
    if (own) return { kind: 'own', requestId: own };
    const { request } = link;
    if (request.status === 'closed') return { kind: 'closed' };
    if (await blockedEitherWay(ctx, profile._id, request.requesterId)) return { kind: 'blocked' };
    // "Not sure": no donor can match until the family knows the group (specs `request.notSureNote`) — so nobody is
    // sent through donor setup for it.
    if (request.bloodGroup === 'not_sure') {
      return { kind: 'notEligible', params: notEligibleParams({ reason: 'group' }), notLiveReasons: [] };
    }
    const donor = await donorProfileOf(ctx, profile._id);
    if (!donor) return { kind: 'noDonor', bloodGroup: request.bloodGroup };
    const answered = await ctx.db
      .query('responses')
      .withIndex('by_request_donor', (q) => q.eq('requestId', request._id).eq('donorProfileId', donor._id))
      .first();
    // Alerted earlier (any answer or none yet): their alert has it all.
    if (answered) return { kind: 'answered', requestId: request._id };
    const settings = await getSettings(ctx);
    const now = Date.now();
    const why = whyNotEligible(eligibilityFacts(profile, donor, now, settings), request, now, settings);
    if (why) {
      const { notLiveReasons } = await donorLive(ctx, profile, donor, now);
      return { kind: 'notEligible', params: notEligibleParams(why), notLiveReasons };
    }
    return { kind: 'ready', defaultCallMode: donor.callMode, facts: await publicFacts(ctx, request) };
  },
});

/**
 * `responses.acceptFromLink` 🔁 (F-1002, Q-077) — "I can help" from a shared link: the same "yes" as `accept`, for a
 * donor no wave reached. Their answer joins the request as wave 0 with no volunteer, written in the same transaction
 * as the "yes", so a refused one leaves nothing behind. A donor the request already alerted answers on that alert.
 * Their own request (or one theirs was merged into): ERR_FORBIDDEN.
 */
export const acceptFromLink = donorMutation({
  args: { slug: v.string(), clientId: v.string(), selfCheck: v.literal(true), callMode },
  handler: async (ctx, args) => {
    const clientId = must(checkClientId(args.clientId));
    const profile = ctx.caller.profile;
    const link = await linkedPost(ctx, args.slug, profile.isDemo, 'sharedLinks');
    if (ownLinked(link, profile._id)) throw appError('ERR_FORBIDDEN');
    const { request } = link;
    const alerted = await ctx.db
      .query('responses')
      .withIndex('by_request_donor', (q) => q.eq('requestId', request._id).eq('donorProfileId', ctx.donor._id))
      .first();
    const response = alerted ?? (await joinFromLink(ctx, request, args.callMode));
    // `viaLink` only for a donor a link brought (a donor alerted by a wave or a volunteer was reached by that).
    const viaLink = alerted === null || (alerted.wave === 0 && alerted.viaVolunteerId === undefined);
    const answer = await acceptAnswer(ctx, { response, request, clientId, callMode: args.callMode, viaLink });
    return { requestId: request._id, ...answer };
  },
});

/** A shared-link donor's answer row: wave 0, no volunteer, opened now (rolled back with the "yes" if it is refused). */
async function joinFromLink(ctx: DonorMutationCtx, request: Doc<'requests'>, callMode: CallMode) {
  const now = Date.now();
  const id = await ctx.db.insert('responses', {
    requestId: request._id,
    donorProfileId: ctx.donor._id,
    donorId: ctx.caller.profile._id,
    wave: 0,
    state: 'opened',
    notifiedAt: now,
    openedAt: now,
    callMode,
    isDemo: request.isDemo,
  });
  const response = await ctx.db.get(id);
  if (!response) throw appError('ERR_NOT_FOUND');
  return response;
}

const declineReason = v.union(
  v.literal('busy'),
  v.literal('far'),
  v.literal('donated'),
  v.literal('unwell'),
  v.literal('other'),
);

/**
 * `responses.decline` — "Can't this time" with an optional reason. "Donated recently" with a date updates the
 * donor's last donation (a date without a type counts as whole blood, the longer interval) and their eligibility.
 * Sent again after it went through (the outbox, when the first reply was lost), it returns `null` and changes nothing.
 */
export const decline = donorMutation({
  args: { requestId: v.id('requests'), reason: v.optional(declineReason), donatedDate: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const { donor } = ctx;
    const response = await myResponse(ctx, args.requestId, donor._id);
    const request = await visibleRequest(ctx, args.requestId, ctx.caller.profile.isDemo);
    // Sent again by the outbox after the first reply was lost (Q-058): that answer is already in, nothing changes.
    if (response.state === 'declined') return null;
    if (!canAnswer(response.state)) throw appError('ERR_ALREADY_RESPONDED');
    const now = Date.now();
    const donated =
      args.reason === 'donated' && args.donatedDate !== undefined
        ? must(checkLastDonation(false, args.donatedDate, dhakaDate(now)))
        : undefined;

    await ctx.db.patch(response._id, {
      state: 'declined',
      ...(args.reason !== undefined ? { declineReason: args.reason } : {}),
      ...(response.openedAt === undefined ? { openedAt: now } : {}),
    });
    if (donated !== undefined) {
      const lastDonationDate = laterDonation(donor.lastDonationDate, donated);
      const lastDonationType =
        lastDonationDate === donor.lastDonationDate ? (donor.lastDonationType ?? 'whole_blood') : 'whole_blood';
      const history: DonationHistory = {
        gender: donor.gender,
        neverDonated: false,
        lastDonationDate,
        lastDonationType,
      };
      await ctx.db.patch(donor._id, {
        neverDonated: false,
        lastDonationDate,
        lastDonationType,
        ...computeEligibility(history, await getSettings(ctx)),
      });
    }
    await logEvent(ctx, {
      name: 'donor_declined',
      isDemo: request.isDemo,
      requestId: request._id,
      actorRole: ctx.caller.profile.role,
      props: { reason: args.reason ?? null },
    });
    return null;
  },
});

/** The caller's own response and its request (same area, not removed), or ERR_NOT_FOUND. */
async function ownResponse(ctx: QueryCtx, responseId: Id<'responses'>, donor: Doc<'donorProfiles'>, isDemo: boolean) {
  const response = await ctx.db.get(responseId);
  if (!response || response.donorProfileId !== donor._id) throw appError('ERR_NOT_FOUND');
  const request = await visibleRequest(ctx, response.requestId, isDemo);
  return { response, request };
}

/**
 * Takes a confirmed or standby donor off the request (`withdrew`). A confirmed place goes to the first standby
 * donor, else the search runs again (`_lib/slots.ts`, Q-031). Nothing happens on a closed request or a response
 * that holds no place any more (a repeated tap).
 */
export async function withdrawResponse(
  ctx: Parameters<typeof replaceDonor>[0],
  response: Doc<'responses'>,
  request: Doc<'requests'>,
  actorRole: string,
): Promise<void> {
  if (request.status === 'closed') return;
  if (response.state !== 'confirmed' && response.state !== 'standby') return;
  await ctx.db.patch(response._id, { state: 'withdrew' });
  await endTrip(ctx, response, 'withdrew');
  await logEvent(ctx, {
    name: 'donor_withdrew',
    isDemo: request.isDemo,
    requestId: request._id,
    actorRole,
    props: { from: response.state },
  });
  if (response.state === 'confirmed') await replaceDonor(ctx, request, await getSettings(ctx), Date.now(), false);
}

/**
 * `responses.answerStillComing` — SCR-D04's prompt card after NTF-08. "Yes, on my way" is recorded on a confirmed
 * place (it ends that question's S-16 wait); "I can't make it anymore" is the withdraw flow.
 */
export const answerStillComing = donorMutation({
  args: { responseId: v.id('responses'), answer: v.union(v.literal('yes'), v.literal('cant')) },
  handler: async (ctx, { responseId, answer }) => {
    const profile = ctx.caller.profile;
    const { response, request } = await ownResponse(ctx, responseId, ctx.donor, profile.isDemo);
    if (response.state !== 'confirmed' || request.status === 'closed') return null;
    await ctx.db.patch(responseId, { stillComingAnswer: answer, stillComingAnsweredAt: Date.now() });
    await logEvent(ctx, {
      name: 'still_coming_answered',
      isDemo: request.isDemo,
      requestId: request._id,
      actorRole: profile.role,
      props: { answer },
    });
    if (answer === 'cant') await withdrawResponse(ctx, response, request, profile.role);
    return null;
  },
});

/** `responses.withdraw` — "I can't make it anymore" (SCR-D04), from a confirmed or standby place. */
export const withdraw = donorMutation({
  args: { responseId: v.id('responses') },
  handler: async (ctx, { responseId }) => {
    const profile = ctx.caller.profile;
    const { response, request } = await ownResponse(ctx, responseId, ctx.donor, profile.isDemo);
    await withdrawResponse(ctx, response, request, profile.role);
    return null;
  },
});

// ── "Did the donation happen?" (SCR-M09, F-502, Q-033) ─────────────────────

const outcome = v.union(v.literal('donated'), v.literal('did_not_donate'), v.literal('not_yet'));

/** The request as SCR-M09 names it: group, component and place — no people data. */
async function outcomeRequestSummary(ctx: QueryCtx, request: Doc<'requests'>) {
  const names = await requestPlaceNames(ctx, request);
  return {
    requestId: request._id,
    bloodGroup: request.bloodGroup,
    component: request.component,
    place: names.place,
    area: names.area,
  };
}

/** The caller's own place on the request as a donor, if they held a confirmed one (also "not responding"). */
async function ownOutcomeResponse(ctx: QueryCtx, request: Doc<'requests'>, profileId: Id<'profiles'>) {
  if (request.hiddenByModerator) return null;
  const donor = await donorProfileOf(ctx, profileId);
  if (!donor) return null;
  const response = await ctx.db
    .query('responses')
    .withIndex('by_request_donor', (q) => q.eq('requestId', request._id).eq('donorProfileId', donor._id))
    .first();
  return response && hasOutcomeToGive(response.state) ? { donor, response } : null;
}

/**
 * `responses.outcomeView` (SCR-M09): for the family, each donor who held a confirmed place (first name and the
 * family's answer); for such a donor, their own answer. Whether a final answer can still be changed (S-18 days).
 */
export const outcomeView = memberQuery({
  args: { requestId: v.id('requests') },
  handler: async (ctx, { requestId }) => {
    const { caller } = ctx;
    const request = await ctx.db.get(requestId);
    if (!request || request.isDemo !== caller.isDemo) throw appError('ERR_NOT_FOUND');
    const settings = await getSettings(ctx);
    const now = Date.now();
    const summary = await outcomeRequestSummary(ctx, request);
    if (request.requesterId === caller.profile._id) {
      const donors = [];
      for (const response of await outcomeTargets(ctx, request._id)) {
        const profile = await ctx.db.get(response.donorId);
        if (!profile) continue;
        donors.push({
          responseId: response._id,
          firstName: profile.firstName,
          outcome: response.outcomeRequester ?? null,
          canChange: canChangeOutcome(response.outcomeRequester, response.outcomeRequesterAt, now, settings),
        });
      }
      return { as: 'requester' as const, request: summary, donors, practice: request.isDemo };
    }
    const own = await ownOutcomeResponse(ctx, request, caller.profile._id);
    if (!own) throw appError('ERR_NOT_FOUND');
    const { response } = own;
    return {
      as: 'donor' as const,
      request: summary,
      mine: {
        responseId: response._id,
        outcome: response.outcomeDonor ?? null,
        canChange: canChangeOutcome(response.outcomeDonor, response.outcomeDonorAt, now, settings),
      },
      practice: request.isDemo,
    };
  },
});

/** Home looks at the caller's latest notifications for NTF-10s (the prompt is always recent). */
const RECENT_PROMPTS = 50;
/** At most this many "Did the donation happen?" rows on Home. */
const PENDING_SHOWN = 3;

/**
 * `responses.pendingOutcomes` (SCR-M01 card, G-19 "a card on next app open"): requests the caller was asked about
 * (NTF-10) and still owes a final answer for, newest first.
 */
export const pendingOutcomes = memberQuery({
  args: {},
  handler: async (ctx) => {
    const { caller } = ctx;
    const recent = await ctx.db
      .query('notifications')
      .withIndex('by_recipient_template', (q) => q.eq('recipientId', caller.profile._id).eq('template', 'NTF-10'))
      .order('desc')
      .take(RECENT_PROMPTS);
    const seen = new Set<Id<'requests'>>();
    const pending = [];
    for (const notification of recent) {
      const requestId = notification.requestId;
      if (requestId === undefined || seen.has(requestId)) continue;
      seen.add(requestId);
      const request = await ctx.db.get(requestId);
      if (!request || request.isDemo !== caller.isDemo) continue;
      const owes =
        request.requesterId === caller.profile._id
          ? requesterOwesAnswer(await outcomeTargets(ctx, request._id))
          : await ownOutcomeResponse(ctx, request, caller.profile._id).then(
              (own) => own !== null && !isFinal(own.response.outcomeDonor),
            );
      if (owes) pending.push(await outcomeRequestSummary(ctx, request));
      if (pending.length === PENDING_SHOWN) break;
    }
    return pending;
  },
});

/**
 * `responses.recordOutcome` (SCR-M09): the family about a donor (`responseId`), or a donor about themselves. Only the
 * donor's own "Yes, donated" starts their rest period (G-19): the date is today unless given — from the day they were
 * confirmed to today — and the type is the request's component; the later of the known and the new date counts. The
 * first donation a donor confirms on a request turns each confirmed donor who stayed silent at "Still coming?" into a
 * no-show (PRD §5.5, S-37). A final answer can be changed for S-18 days; the same answer again changes nothing.
 */
export const recordOutcome = memberMutation({
  args: {
    requestId: v.id('requests'),
    responseId: v.optional(v.id('responses')),
    outcome,
    donationDate: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { caller } = ctx;
    const request = await ctx.db.get(args.requestId);
    if (!request || request.isDemo !== caller.isDemo) throw appError('ERR_NOT_FOUND');
    const settings = await getSettings(ctx);
    const now = Date.now();

    if (request.requesterId === caller.profile._id) {
      const response = args.responseId === undefined ? null : await ctx.db.get(args.responseId);
      if (!response || response.requestId !== request._id || !hasOutcomeToGive(response.state))
        throw appError('ERR_NOT_FOUND');
      if (response.outcomeRequester === args.outcome) return null;
      if (!canChangeOutcome(response.outcomeRequester, response.outcomeRequesterAt, now, settings))
        throw appError('ERR_ALREADY_RESPONDED');
      await ctx.db.patch(response._id, { outcomeRequester: args.outcome, outcomeRequesterAt: now });
      if (args.outcome !== 'not_yet') await endTrip(ctx, response, 'closed');
      await logEvent(ctx, {
        name: 'donation_reported_by_requester',
        isDemo: request.isDemo,
        requestId: request._id,
        actorRole: caller.role,
        props: {
          outcome: args.outcome,
          changed: response.outcomeRequester !== undefined,
          was: response.outcomeRequester ?? 'none',
        },
      });
      return null;
    }

    const own = await ownOutcomeResponse(ctx, request, caller.profile._id);
    if (!own || (args.responseId !== undefined && args.responseId !== own.response._id))
      throw appError('ERR_NOT_FOUND');
    const { donor, response } = own;
    if (response.outcomeDonor === args.outcome) return null;
    if (!canChangeOutcome(response.outcomeDonor, response.outcomeDonorAt, now, settings))
      throw appError('ERR_ALREADY_RESPONDED');

    let donated: string | undefined;
    if (args.outcome === 'donated') {
      const today = dhakaDate(now);
      donated = args.donationDate === undefined ? today : must(checkLastDonation(false, args.donationDate, today));
      if (donated === undefined || !donationDateFits(donated, dhakaDate(response.confirmedAt ?? now), today))
        throw appError('ERR_VALIDATION');
    }
    const firstDonation = donated !== undefined && !(await donationConfirmedBefore(ctx, request._id));
    // `donatedOn` goes with the answer: kept for "Yes, I donated", removed by any other answer (Q-083).
    await ctx.db.patch(response._id, { outcomeDonor: args.outcome, outcomeDonorAt: now, donatedOn: donated });
    if (args.outcome !== 'not_yet') await endTrip(ctx, response, 'closed');
    if (donated !== undefined) {
      await startRestPeriod(ctx, donor, donated, request.component, settings);
      if (firstDonation) await countSilentNoShows(ctx, request, response._id, now, settings);
    }
    await logEvent(ctx, {
      name: 'donation_confirmed_by_donor',
      isDemo: request.isDemo,
      requestId: request._id,
      actorRole: caller.role,
      // `was` (the previous answer) lets the dashboard count donations net of changed answers (rules/stats.ts).
      props: {
        outcome: args.outcome,
        changed: response.outcomeDonor !== undefined,
        was: response.outcomeDonor ?? 'none',
      },
    });
    return null;
  },
});

type Ctx = Parameters<typeof replaceDonor>[0];

/** A donor has already confirmed a donation on this request (the no-show for silence is counted once). */
async function donationConfirmedBefore(ctx: Ctx, requestId: Id<'requests'>): Promise<boolean> {
  const events = await ctx.db
    .query('events')
    .withIndex('by_request', (q) => q.eq('requestId', requestId))
    .collect();
  return events.some((e) => e.name === 'donation_confirmed_by_donor' && e.props?.outcome === 'donated');
}

/** The donor's rest period from a donation on `date` of `component` (the later of the known and the new date). */
async function startRestPeriod(
  ctx: Ctx,
  donor: Doc<'donorProfiles'>,
  date: string,
  component: Doc<'requests'>['component'],
  settings: Settings,
): Promise<void> {
  const lastDonationDate = laterDonation(donor.lastDonationDate, date);
  const keepKnown = lastDonationDate !== date;
  const lastDonationType = keepKnown ? (donor.lastDonationType ?? 'whole_blood') : component;
  const history: DonationHistory = { gender: donor.gender, neverDonated: false, lastDonationDate, lastDonationType };
  await ctx.db.patch(donor._id, {
    neverDonated: false,
    lastDonationDate,
    lastDonationType,
    ...computeEligibility(history, settings),
  });
}

/** PRD §5.5: each other confirmed donor who stayed silent at "Still coming?" gets one no-show (ranking only, S-37). */
async function countSilentNoShows(
  ctx: Ctx,
  request: Doc<'requests'>,
  donatedResponseId: Id<'responses'>,
  now: number,
  settings: Settings,
): Promise<void> {
  const confirmed = await ctx.db
    .query('responses')
    .withIndex('by_request_state', (q) => q.eq('requestId', request._id).eq('state', 'confirmed'))
    .collect();
  for (const response of confirmed) {
    if (response._id === donatedResponseId || !silentNoShow(response)) continue;
    const donorProfile = await ctx.db.get(response.donorProfileId);
    if (donorProfile)
      await ctx.db.patch(donorProfile._id, { noShowAt: withNoShow(donorProfile.noShowAt, now, settings) });
  }
}
