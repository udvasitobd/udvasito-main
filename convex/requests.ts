/**
 * Blood requests — specs §6.2: `create` (SCR-M02, and SCR-V05 for a volunteer), `getForOwner`, `close`, `update`
 * ("Need more bags"), `reopen` and `markDonorNotResponding` (SCR-M03), `listMine` (SCR-M04), `repeatDraft` ("Request
 * again", Q-082), `publicView` (SCR-P02), `shareInfo`, `shareCard` and `markShared` (SCR-M05), `familyPosts` and
 * `claimFamilyPost` (a volunteer's post the family takes over, Q-080).
 *
 * The contact number is checked (VAL-03) and stored; it is never put in events, logs or errors (CLAUDE.md rule 3)
 * and is read back only through `_lib/visibility.ts`.
 */
import { paginationOptsValidator } from 'convex/server';
import { v } from 'convex/values';

import { internal } from './_generated/api';
import type { Doc, Id } from './_generated/dataModel';
import { internalQuery, type MutationCtx, type QueryCtx } from './_generated/server';
import { roundKm } from './_lib/alertText';
import { writeAudit } from './_lib/audit';
import {
  assertSameArea,
  getAuthUserId,
  hasRole,
  memberAction,
  memberMutation,
  memberQuery,
  publicQuery,
  type Role,
  volunteerMutation,
} from './_lib/auth';
import { bloodBanksNear } from './_lib/bloodBanks';
import { cloudinaryConfig, ensureCard } from './_lib/cloudinary';
import { duplicateFacts, followMerges, mergeRequests, openRequestsAlike } from './_lib/duplicates';
import { appError, validationError } from './_lib/errors';
import { logEvent } from './_lib/events';
import { checkPlaceChain } from './_lib/places';
import { practiceAccountOff } from './_lib/practice';
import { rateLimitedError, rateLimiter } from './_lib/rateLimits';
import { randomBytes } from './_lib/random';
import { heldByVolunteer, progressOf, requestBasics } from './_lib/requestFacts';
import { closeRequest, neededByMoved } from './_lib/requestLifecycle';
import { requestPlaceNames } from './_lib/requestPlace';
import { getSetting, getSettings } from './_lib/settings';
import { findLinkedRequest, linkedPost, ownLinked, publicFacts, siteUrl, type PublicFacts } from './_lib/sharedLinks';
import { cardLines, shareLink, shareText } from './_lib/shareText';
import { deleteStoredFile, ownerSlip } from './_lib/slips';
import { moreBagsNeeded, promoteStandby, releasePlacesOnTakeover, replaceDonor, syncCoverage } from './_lib/slots';
import { endTrip } from './_lib/trips';
import {
  confirmedDonorPhoneFor,
  handOverReveals,
  hotlinePhoneFor,
  isOwnVerifiedPhone,
  moveSlotRevealExpiry,
  slotRevealExists,
} from './_lib/visibility';
import { claimHolds } from './_lib/claims';
import { caseRequest, countClaim, onDutyFor, volunteerProfileOf } from './_lib/volunteers';
import { autoCloseAt, canReopen, canRepeat, reopenUntil } from './rules/lifecycle';
import { duplicateWindowStart, mergeBlocker, newestDuplicate } from './rules/duplicates';
import { canAttachSlip, checkStoredSlip } from './rules/slips';
import { canCreateRequest } from './rules/limits';
import { distanceKm, insideBangladesh } from './rules/places';
import {
  checkClientId,
  checkComponent,
  checkNeededBy,
  checkNote,
  checkPatientName,
  checkPlace,
  checkRequestGroup,
  checkUnits,
  checkWard,
  roundPoint,
  SLUG_LENGTH,
  slugFromBytes,
  urgencyOf,
} from './rules/request';
import { contactExpiry, withNoShow } from './rules/responses';
import { dhakaMonthStart } from './rules/time';
import { checkPhone, type Checked } from './rules/validation';
import { component, lang, requestGroup } from './schema';

/** Statuses that count as "open" for S-22 (a covered request can still need more bags). */
const OPEN_STATUSES = ['live', 'covered'] as const;
const ALL_STATUSES = ['live', 'covered', 'closed'] as const;

function must<T>(result: Checked<T>): T {
  if (!result.ok) throw validationError(result.error);
  return result.value;
}

/** Open requests now, and requests created since 00:00 on the 1st of this month (Dhaka) — both by index. */
async function requestCounts(ctx: MutationCtx, requesterId: Id<'profiles'>, now: number) {
  const count = async (status: Doc<'requests'>['status'], since?: number) =>
    (
      await ctx.db
        .query('requests')
        .withIndex('by_requester_status', (q) => {
          const mine = q.eq('requesterId', requesterId).eq('status', status);
          return since === undefined ? mine : mine.gte('_creationTime', since);
        })
        .collect()
    ).length;
  const monthStart = dhakaMonthStart(now);
  const [open, thisMonth] = await Promise.all([
    Promise.all(OPEN_STATUSES.map((status) => count(status))),
    Promise.all(ALL_STATUSES.map((status) => count(status, monthStart))),
  ]);
  const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
  return { open: sum(open), thisMonth: sum(thisMonth) };
}

async function uniqueSlug(ctx: MutationCtx): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const slug = slugFromBytes(randomBytes(SLUG_LENGTH));
    const taken = await ctx.db
      .query('requests')
      .withIndex('by_publicSlug', (q) => q.eq('publicSlug', slug))
      .first();
    if (!taken) return slug;
  }
  throw appError('ERR_INTERNAL');
}

/** Where the request is: the chosen hospital, or the chosen thana (its centre, or the rounded point sent). */
async function resolvePlace(
  ctx: MutationCtx,
  caller: { isDemo: boolean },
  args: {
    hospitalId?: Id<'hospitals'>;
    divisionId: Id<'places'>;
    districtId: Id<'places'>;
    upazilaId: Id<'places'>;
    placeText?: string;
    approxLat?: number;
    approxLng?: number;
  },
) {
  const { placeText } = must(checkPlace(args));
  if (args.hospitalId) {
    const hospital: Doc<'hospitals'> | null = await ctx.db.get(args.hospitalId);
    if (!hospital || !hospital.active) throw validationError({ field: 'place', messageKey: 'validation.VAL-07.empty' });
    assertSameArea(caller, hospital);
    const point = roundPoint(hospital);
    return {
      hospitalId: hospital._id,
      divisionId: hospital.divisionId,
      districtId: hospital.districtId,
      upazilaId: hospital.upazilaId,
      approxLat: point.lat,
      approxLng: point.lng,
    };
  }
  const upazila = await checkPlaceChain(ctx, args, { field: 'place', messageKey: 'validation.VAL-07.empty' });
  const sent =
    args.approxLat !== undefined && args.approxLng !== undefined && insideBangladesh(args.approxLat, args.approxLng)
      ? { lat: args.approxLat, lng: args.approxLng }
      : upazila;
  const point = roundPoint(sent);
  return {
    divisionId: args.divisionId,
    districtId: args.districtId,
    upazilaId: args.upazilaId,
    placeText,
    approxLat: point.lat,
    approxLng: point.lng,
  };
}

/**
 * Post a request (SCR-M02). Called again with the same `clientId` (a retry after a dropped connection) it returns the
 * first request instead of making a second one.
 */
export const create = memberMutation({
  args: {
    clientId: v.string(),
    bloodGroup: requestGroup,
    component,
    isDengue: v.boolean(),
    unitsNeeded: v.number(),
    hospitalId: v.optional(v.id('hospitals')),
    divisionId: v.id('places'),
    districtId: v.id('places'),
    upazilaId: v.id('places'),
    placeText: v.optional(v.string()),
    approxLat: v.optional(v.number()),
    approxLng: v.optional(v.number()),
    neededBy: v.number(),
    contactPhone: v.string(),
    patientName: v.optional(v.string()),
    ward: v.optional(v.string()),
    note: v.optional(v.string()),
    // `volunteer_paste`: a volunteer posting for a family from the family's public post (SCR-V05, Q-080).
    source: v.union(
      v.literal('form'),
      v.literal('voice'),
      v.literal('text'),
      v.literal('paste'),
      v.literal('volunteer_paste'),
    ),
    aiAssisted: v.boolean(),
    lang,
  },
  handler: async (ctx, args) => {
    const { caller } = ctx;
    const clientId = must(checkClientId(args.clientId));
    const earlier = await ctx.db
      .query('requests')
      .withIndex('by_clientId', (q) => q.eq('clientId', clientId))
      .first();
    if (earlier) {
      // A volunteer's retry still finds their post after the family took it over (Q-080) — on SCR-V03, not SCR-M03.
      if (earlier.requesterId === caller.profile._id) return { requestId: earlier._id, existing: true };
      if (earlier.createdByVolunteerId !== caller.profile._id) throw appError('ERR_FORBIDDEN');
      return { requestId: earlier._id, existing: true, handedOver: true };
    }
    const forFamily = args.source === 'volunteer_paste';
    if (forFamily && !(hasRole(caller.role, 'volunteer') && (await getSetting(ctx, 'features')).volunteerPost))
      throw appError('ERR_FORBIDDEN');

    const now = Date.now();
    const bloodGroup = must(checkRequestGroup(args.bloodGroup));
    const chosenComponent = must(checkComponent(bloodGroup, args.component));
    const unitsNeeded = must(checkUnits(args.unitsNeeded));
    const neededBy = must(checkNeededBy(args.neededBy, now));
    const contactPhone = must(checkPhone(args.contactPhone, 'contactPhone'));
    const patientName = must(checkPatientName(args.patientName));
    const ward = must(checkWard(args.ward));
    const note = must(checkNote(args.note));
    const place = await resolvePlace(ctx, caller, args);

    const settings = await getSettings(ctx);
    const limit = canCreateRequest(
      { phoneVerified: caller.profile.phoneVerified, volunteer: caller.role !== 'member' },
      await requestCounts(ctx, caller.profile._id, now),
      settings,
    );
    if (!limit.ok)
      throw limit.code === 'ERR_OPEN_REQUEST_LIMIT' ? appError(limit.code, limit.params) : appError(limit.code);

    const requestId = await ctx.db.insert('requests', {
      requesterId: caller.profile._id,
      source: args.source,
      clientId,
      bloodGroup,
      component: chosenComponent,
      isDengue: args.isDengue,
      unitsNeeded,
      unitsConfirmed: 0,
      ...place,
      neededBy,
      urgency: urgencyOf(neededBy, now),
      ...(patientName ? { patientName } : {}),
      ...(ward ? { ward } : {}),
      ...(note ? { note } : {}),
      contactPhone,
      // A volunteer's post carries the family's number from the post: not verified until the family takes it over.
      contactPhoneVerified: !forFamily && isOwnVerifiedPhone(caller.profile, contactPhone),
      ...(forFamily ? { createdByVolunteerId: caller.profile._id } : {}),
      lang: args.lang,
      publicSlug: await uniqueSlug(ctx),
      status: 'live',
      wave: 0,
      volunteerShownIds: [],
      fallbackShown: false,
      zeroEligibleAtPublish: false,
      verifiedBadge: false,
      slipStatus: 'none',
      revealsFrozen: false,
      hiddenByModerator: false,
      aiAssisted: args.aiAssisted,
      isDemo: caller.isDemo,
    });
    await logEvent(ctx, {
      name: 'request_published',
      isDemo: caller.isDemo,
      requestId,
      actorRole: caller.role,
      props: { aiAssisted: args.aiAssisted, source: args.source },
    });
    await ctx.scheduler.runAfter(0, internal.matching.startRequest, { requestId });
    await ctx.scheduler.runAt(autoCloseAt(neededBy, settings), internal.lifecycle.autoClose, { requestId });
    // Automatic flags in a job of their own, so they never delay or fail the request (F-803, Q-050). Volunteers and
    // admins post for many families, so only a member's own requests are read for request farming.
    await ctx.scheduler.runAfter(0, internal.flags.checkRequest, { requestId, farming: caller.role === 'member' });
    return { requestId, existing: false };
  },
});

type Owner = { profile: Doc<'profiles'>; isDemo: boolean };

/** The caller's own request. Anyone else's (or one across the practice / real line) is simply not found. */
export async function ownRequest(
  ctx: QueryCtx,
  requestId: Id<'requests'>,
  caller: Owner,
): Promise<Doc<'requests'>> {
  const request = await ctx.db.get(requestId);
  if (!request || request.requesterId !== caller.profile._id || request.isDemo !== caller.isDemo)
    throw appError('ERR_NOT_FOUND');
  return request;
}

/**
 * "Request again" (F-210, Q-082) for this caller: the switch on, an active account, the caller's own request in their
 * world, and one `canRepeat` allows.
 */
function repeatable(request: Doc<'requests'>, caller: Owner, switchOn: boolean): boolean {
  return (
    switchOn &&
    caller.profile.status === 'active' &&
    request.requesterId === caller.profile._id &&
    request.isDemo === caller.isDemo &&
    canRepeat({ ...request, heldByVolunteer: heldByVolunteer(request) })
  );
}

/** Who may close a request (specs §6.3 `requests.close`): its family, the volunteer who claimed it, or an admin. */
async function closableRequest(
  ctx: QueryCtx,
  requestId: Id<'requests'>,
  caller: Owner & { role: Role },
): Promise<Doc<'requests'>> {
  const request = await ctx.db.get(requestId);
  if (!request || request.isDemo !== caller.isDemo) throw appError('ERR_NOT_FOUND');
  if (request.requesterId === caller.profile._id || hasRole(caller.role, 'admin')) return request;
  if (request.claimedByVolunteerId !== undefined) {
    const volunteer = await volunteerProfileOf(ctx, caller.profile._id);
    if (volunteer?._id === request.claimedByVolunteerId && volunteer.status === 'approved') return request;
  }
  throw appError('ERR_NOT_FOUND');
}

/**
 * `requests.getForOwner` 📞 (SCR-M03) — live status for the requester: progress counts and one card per confirmed
 * donor. A donor's number comes only through `confirmedDonorPhoneFor` (a live reveal; none for "I'll call them").
 * After S-13 without a "yes" it shows up to S-14 on-duty volunteers with their numbers (V09, `hotlinePhoneFor`) — until
 * then a countdown when one is on duty — or else the helpline (`fallbackShown`; its number is fetched on tap, D-R3,
 * so it is not in this answer); when no donor matched at publish it adds the district's blood banks (F-504).
 */
export const getForOwner = memberQuery({
  args: { requestId: v.id('requests') },
  handler: async (ctx, { requestId }) => {
    const { caller } = ctx;
    const request = await ownRequest(ctx, requestId, caller);
    const now = Date.now();
    const point = { lat: request.approxLat, lng: request.approxLng };
    const [names, responses] = await Promise.all([
      requestPlaceNames(ctx, request),
      ctx.db
        .query('responses')
        .withIndex('by_request_state', (q) => q.eq('requestId', request._id))
        .collect(),
    ]);
    // Confirmed donors in the order they said yes; a donor marked "not responding" stays listed after them, in case
    // they call (SCR-M03). A merged request still lists the donors who said yes to it and moved on (Q-076).
    const answers = request.mergedIntoId ? [...responses, ...(await answersMovedFrom(ctx, request))] : responses;
    const confirmed = answers
      .filter((r) => r.state === 'confirmed' || r.state === 'not_responding')
      .sort(
        (a, b) =>
          Number(a.state === 'not_responding') - Number(b.state === 'not_responding') ||
          (a.confirmedAt ?? 0) - (b.confirmedAt ?? 0),
      );
    const confirmedDonors = [];
    for (const response of confirmed) {
      const [donorProfile, profile] = await Promise.all([
        ctx.db.get(response.donorProfileId),
        ctx.db.get(response.donorId),
      ]);
      if (!donorProfile || !profile) continue;
      const home = await ctx.db.get(donorProfile.upazilaId);
      const phone = await confirmedDonorPhoneFor(ctx, caller.profile, profile, request, now);
      // A "share numbers" donor whose number was held back by S-23 calls the family instead (Q-036).
      const held =
        response.callMode === 'mutual' &&
        !request.revealsFrozen &&
        !(await slotRevealExists(ctx, { viewerId: caller.profile._id, subjectId: profile._id, requestId }));
      confirmedDonors.push({
        responseId: response._id,
        /** Who "Report a problem" on this card is about (SCR-C01). */
        profileId: profile._id,
        firstName: profile.firstName,
        group: donorProfile.bloodGroup,
        area: { en: home?.nameEn ?? '', bn: home?.nameBn ?? '' },
        km: home ? roundKm(distanceKm(home, point)) : null,
        phone: phone ?? null,
        callMode: held ? ('donor_calls' as const) : response.callMode,
        notResponding: response.state === 'not_responding',
      });
    }
    const live = request.status === 'live';
    // F-504: told at once when no donor matches at all, with the helpline and the district's blood banks.
    const noDonors = live && request.zeroEligibleAtPublish;
    // V09: the volunteers the hotline showed this family, while the request is open.
    const volunteers = [];
    for (const volunteerId of request.status === 'closed' ? [] : request.volunteerShownIds) {
      const volunteer = await ctx.db.get(volunteerId);
      const profile = volunteer ? await ctx.db.get(volunteer.profileId) : null;
      if (!volunteer || volunteer.status !== 'approved' || !profile || profile.status !== 'active') continue;
      const phone = await hotlinePhoneFor(ctx, caller.profile, profile, request, now);
      if (phone) volunteers.push({ profileId: profile._id, firstName: profile.firstName, phone });
    }
    const progress = progressOf(responses);
    const features = await getSetting(ctx, 'features');
    // "A volunteer's number will appear in 0:21" — only while one is on duty for this area and nobody has said yes.
    const hotlineWaiting =
      live &&
      !request.fallbackShown &&
      request.volunteerShownIds.length === 0 &&
      progress.accepted === 0 &&
      (await onDutyFor(ctx, request)).length > 0;
    const volunteerAt = hotlineWaiting
      ? (request.liveSince ?? request._creationTime) + (await getSetting(ctx, 'volunteerHotlineDelaySec')) * 1000
      : null;
    return {
      request: requestBasics(request, names),
      progress,
      wave: request.wave,
      /** S-10 — "Search 2 of 3"; the final wave searches a wider area (compatible groups, S-11). */
      waveCount: await getSetting(ctx, 'waveCount'),
      nextWaveAt: request.nextWaveAt ?? null,
      confirmedDonors,
      /** V09: on-duty volunteers shown after S-13 without a "yes" (first name and number), while the request is open. */
      volunteers,
      /** When the hotline looks for a volunteer (the countdown), or null. */
      volunteerAt,
      /**
       * No donor said yes within S-13 and no volunteer is on duty → the helpline button (fetched on tap, D-R3). Also
       * when every volunteer shown can no longer be shown (left, blocked), so the family is never left with nobody.
       */
      fallbackShown:
        live && (request.fallbackShown || (request.volunteerShownIds.length > 0 && volunteers.length === 0)),
      noDonors: { show: noDonors, bloodBanks: noDonors ? await bloodBanksNear(ctx, request) : [] },
      revealsFrozen: request.revealsFrozen,
      /** "Reopen request" until then (S-34, before needed-by — Q-032); null = it cannot be reopened. */
      reopenUntil: reopenUntil(request, await getSettings(ctx)),
      /** Shows CMP-PracticeBadge (specs §1.9). */
      practice: request.isDemo,
      /** A frozen account views its request without actions or numbers (G6, Q-035). */
      readOnly: caller.profile.status !== 'active',
      /** Closed as merged (Q-076): "Open that request" — the family's own (SCR-M03) or another's `/r/<slug>`. */
      mergedInto: await mergedIntoFor(ctx, request, caller.profile._id),
      /** The hospital slip (F-209, Q-081): its check and whether one may be added now; null while `slips` is off. */
      slip: features.slips ? ownerSlip(request, caller.profile.status !== 'active') : null,
      /** "Request again" on the closed request (F-210, Q-082). */
      canRepeat: repeatable(request, caller, features.repeatRequest),
    };
  },
});

/**
 * `requests.generateSlipUploadUrl` (F-209, US-R13, Q-081): a one-time address the app sends the shrunk slip photo to
 * (VAL-12), for the family's open request that is not verified yet and has no slip waiting for a check. 10 a day per
 * person (`slipUploadsPerDay`). Not found while `features.slips` is off.
 */
export const generateSlipUploadUrl = memberMutation({
  args: { requestId: v.id('requests') },
  handler: async (ctx, { requestId }) => {
    const { caller } = ctx;
    const request = await ownRequest(ctx, requestId, caller);
    if (!(await getSetting(ctx, 'features')).slips) throw appError('ERR_NOT_FOUND');
    if (request.status === 'closed') throw appError('ERR_REQUEST_CLOSED');
    if (!canAttachSlip(request)) throw appError('ERR_NOT_FOUND');
    const limit = await rateLimiter.limit(ctx, 'slipUploadsPerDay', { key: caller.profile._id });
    if (!limit.ok) throw rateLimitedError(limit.retryAfter);
    return { uploadUrl: await ctx.storage.generateUploadUrl() };
  },
});

/**
 * `requests.attachSlip` (F-209, US-R13, Q-081): keeps the uploaded photo as the request's slip, waiting for a
 * volunteer's check (`slipStatus: pending`); a new photo after "Can't verify" replaces the one before, which is
 * deleted. The stored file is checked again (VAL-12: JPEG/PNG/WebP, at most 500 KB). While a slip waits for a check,
 * or once the request is verified, the upload is deleted and nothing changes. A file another request or an export
 * keeps is never taken. An error undoes everything here, so a refused upload (a wrong file, a closed request) is left
 * to `retention.sweepUploads`, which deletes it a day later.
 */
export const attachSlip = memberMutation({
  args: { requestId: v.id('requests'), storageId: v.id('_storage') },
  handler: async (ctx, { requestId, storageId }) => {
    const { caller } = ctx;
    const request = await ownRequest(ctx, requestId, caller);
    if (!(await getSetting(ctx, 'features')).slips) throw appError('ERR_NOT_FOUND');
    if (request.slipFileId === storageId) return null; // sent again after a lost answer
    const file = await ctx.db.system.get(storageId);
    if (!file) throw appError('ERR_NOT_FOUND');
    const [keptBy, exported] = await Promise.all([
      ctx.db
        .query('requests')
        .withIndex('by_slipFileId', (q) => q.eq('slipFileId', storageId))
        .first(),
      ctx.db
        .query('exports')
        .withIndex('by_fileId', (q) => q.eq('fileId', storageId))
        .first(),
    ]);
    if (keptBy || exported) throw appError('ERR_NOT_FOUND');
    if (request.status === 'closed') throw appError('ERR_REQUEST_CLOSED');
    if (!canAttachSlip(request)) {
      await ctx.storage.delete(storageId);
      return null;
    }
    const checked = checkStoredSlip(file);
    if (!checked.ok) throw validationError(checked.error);
    if (request.slipFileId) await deleteStoredFile(ctx, request.slipFileId);
    await ctx.db.patch(request._id, {
      slipFileId: storageId,
      slipStatus: 'pending',
      slipReviewedBy: undefined,
      slipReviewReason: undefined,
    });
    return null;
  },
});

/**
 * The answers given to `request` that a merge moved to the request it joined (`mergedFromId`, Q-076) — that request's
 * answers by index, never more than one request's worth.
 */
async function answersMovedFrom(ctx: QueryCtx, request: Doc<'requests'>): Promise<Doc<'responses'>[]> {
  const into = await followMerges(ctx, request);
  if (!into || into._id === request._id) return [];
  const answers = await ctx.db
    .query('responses')
    .withIndex('by_request_state', (q) => q.eq('requestId', into._id))
    .collect();
  return answers.filter((answer) => answer.mergedFromId === request._id);
}

/**
 * Where "Open that request" leads from a merged request: the family's own request by id; another family's only by its
 * anonymised `/r/<slug>`, while that page is on. Null when the request was not merged or that one is gone or hidden.
 */
async function mergedIntoFor(ctx: QueryCtx, request: Doc<'requests'>, viewerId: Id<'profiles'>) {
  if (!request.mergedIntoId) return null;
  const into = await followMerges(ctx, request);
  if (!into || into._id === request._id || into.isDemo !== request.isDemo || into.hiddenByModerator) return null;
  if (into.requesterId === viewerId) return { requestId: into._id, slug: null };
  const features = await getSetting(ctx, 'features');
  return features.duplicateWarning || features.sharedLinks ? { requestId: null, slug: into.publicSlug } : null;
}

/** At most this many on SCR-M01's takeover card (Q-080) — a list length, not a rule number. */
const FAMILY_POSTS = 10;

/**
 * A volunteer's post (SCR-V05) the caller may take over (Q-080): still held by the volunteer, open, not hidden, in the
 * caller's world, with the caller's own **verified** number as its contact number.
 */
function familyPostFor(request: Doc<'requests'>, caller: Owner): boolean {
  return (
    heldByVolunteer(request) &&
    request.status !== 'closed' &&
    !request.hiddenByModerator &&
    request.isDemo === caller.isDemo &&
    request.requesterId !== caller.profile._id &&
    isOwnVerifiedPhone(caller.profile, request.contactPhone)
  );
}

/**
 * `requests.familyPosts` (SCR-M01 item 6a, US-V04, Q-080): the requests a volunteer posted with the caller's verified
 * number that nobody took over yet, searching or covered. Never a phone number. Empty while `features.volunteerPost`
 * is off or the caller's number is not verified.
 */
export const familyPosts = memberQuery({
  args: {},
  handler: async (ctx) => {
    const { caller } = ctx;
    if (!caller.profile.phoneVerified || !(await getSetting(ctx, 'features')).volunteerPost) return [];
    const posts = [];
    for (const status of ['live', 'covered'] as const) {
      const rows = await ctx.db
        .query('requests')
        .withIndex('by_contactPhone', (q) =>
          q.eq('isDemo', caller.isDemo).eq('contactPhone', caller.profile.phone).eq('status', status),
        )
        .collect();
      posts.push(...rows.filter((request) => familyPostFor(request, caller)));
    }
    const page = [];
    for (const request of posts.slice(0, FAMILY_POSTS)) {
      const names = await requestPlaceNames(ctx, request);
      page.push({
        requestId: request._id,
        bloodGroup: request.bloodGroup,
        component: request.component,
        place: names.place,
        area: names.area,
      });
    }
    return page;
  },
});

/**
 * `requests.claimFamilyPost` (US-V04, Q-080): the family takes over a volunteer's post — the caller becomes the
 * requester and the contact number counts as verified (it is theirs). Their own answer to it ends, and so does the place
 * of a donor blocked either way with them (`releasePlacesOnTakeover`); the other numbers already shared move with it
 * (`handOverReveals`). No limit check: the request already exists. Anything else — the switch off, another world, not
 * a volunteer's post, already taken over, closed, hidden, not the caller's verified number — is not found.
 */
export const claimFamilyPost = memberMutation({
  args: { requestId: v.id('requests') },
  handler: async (ctx, { requestId }) => {
    const { caller } = ctx;
    const request = await ctx.db.get(requestId);
    if (!request || !familyPostFor(request, caller) || !(await getSetting(ctx, 'features')).volunteerPost)
      throw appError('ERR_NOT_FOUND');
    const volunteer = await ctx.db.get(request.requesterId);
    await ctx.db.patch(request._id, { requesterId: caller.profile._id, contactPhoneVerified: true });
    const released = await releasePlacesOnTakeover(ctx, request._id, caller.role);
    if (volunteer)
      await handOverReveals(ctx, { request, from: volunteer, to: caller.profile, now: Date.now(), released });
    await writeAudit(ctx, {
      actor: { profileId: caller.profile._id, role: caller.role },
      isDemo: caller.isDemo,
      action: 'family_post_claimed',
      targetType: 'request',
      targetId: request._id,
      meta: { volunteerId: request.requesterId },
    });
    await logEvent(ctx, {
      name: 'family_post_claimed',
      isDemo: caller.isDemo,
      requestId: request._id,
      actorRole: caller.role,
    });
    return null;
  },
});

/**
 * `requests.listMine` (SCR-M04) — the caller's requests, newest first. In `by_requester_status` the statuses sort
 * closed < covered < live, so "active" is the range after `closed` (live first, then covered). `canRepeat`: "Request
 * again" under a closed one (F-210, Q-082).
 */
export const listMine = memberQuery({
  args: { status: v.union(v.literal('active'), v.literal('closed')), paginationOpts: paginationOptsValidator },
  handler: async (ctx, { status, paginationOpts }) => {
    const { caller } = ctx;
    const requesterId = caller.profile._id;
    const repeatOn = (await getSetting(ctx, 'features')).repeatRequest;
    const result = await ctx.db
      .query('requests')
      .withIndex('by_requester_status', (q) =>
        status === 'active'
          ? q.eq('requesterId', requesterId).gt('status', 'closed')
          : q.eq('requesterId', requesterId).eq('status', 'closed'),
      )
      .order('desc')
      .paginate(paginationOpts);
    const page = [];
    for (const request of result.page) {
      if (request.isDemo !== caller.isDemo) continue;
      const names = await requestPlaceNames(ctx, request);
      page.push({
        requestId: request._id,
        bloodGroup: request.bloodGroup,
        component: request.component,
        isDengue: request.isDengue,
        status: request.status,
        closeReason: request.closeReason ?? null,
        unitsNeeded: request.unitsNeeded,
        unitsConfirmed: request.unitsConfirmed,
        neededBy: request.neededBy,
        createdAt: request._creationTime,
        place: names.place,
        area: names.area,
        canRepeat: repeatable(request, caller, repeatOn),
      });
    }
    return { ...result, page };
  },
});

/**
 * `requests.repeatDraft` (F-210, US-R15, Q-082) — what "Request again" copies into SCR-M02 (`?repeat=<requestId>`): the
 * group, whole blood or platelets, dengue, bags, the place and the patient details. Never the contact number (the form
 * starts with the caller's own; rule 2) nor needed-by (the family chooses it again). A hospital no longer listed leaves
 * its district and thana under "My place isn't in the list". Null — an empty form — for a bad id, a request that is not
 * the caller's or cannot be repeated (`canRepeat`), a frozen account, and while `features.repeatRequest` is off.
 */
export const repeatDraft = memberQuery({
  args: { requestId: v.string() },
  handler: async (ctx, args) => {
    const { caller } = ctx;
    const requestId = ctx.db.normalizeId('requests', args.requestId);
    const request = requestId ? await ctx.db.get(requestId) : null;
    if (!request || !repeatable(request, caller, (await getSetting(ctx, 'features')).repeatRequest)) return null;
    const hospital = request.hospitalId ? await ctx.db.get(request.hospitalId) : null;
    const listed = hospital && hospital.active && hospital.isDemo === request.isDemo ? hospital : null;
    const upazila = listed ? await ctx.db.get(listed.upazilaId) : null;
    return {
      bloodGroup: request.bloodGroup,
      component: request.component,
      isDengue: request.isDengue,
      unitsNeeded: request.unitsNeeded,
      hospital: listed
        ? {
            _id: listed._id,
            nameEn: listed.nameEn,
            nameBn: listed.nameBn,
            divisionId: listed.divisionId,
            districtId: listed.districtId,
            upazila: upazila ? { _id: upazila._id, nameEn: upazila.nameEn, nameBn: upazila.nameBn } : null,
          }
        : null,
      divisionId: request.divisionId,
      districtId: request.districtId,
      upazilaId: request.upazilaId,
      placeText: request.placeText ?? null,
      patientName: request.patientName ?? null,
      ward: request.ward ?? null,
      note: request.note ?? null,
    };
  },
});

/**
 * `requests.checkDuplicate` (F-208, SCR-M02, Q-076) — before posting: the newest open request in the caller's area with
 * the same blood group and place, posted within S-31 hours (`rules/duplicates.ts`). Names the hospital — or, without
 * one, the thana; never typed text, names or numbers. Only the caller's own request carries its id ("open that
 * request" opens SCR-M03); anyone else's opens the anonymised `/r/<slug>`. Nothing while `features.duplicateWarning`
 * is off.
 */
export const checkDuplicate = memberQuery({
  args: { bloodGroup: requestGroup, hospitalId: v.optional(v.id('hospitals')), upazilaId: v.id('places') },
  handler: async (ctx, args) => {
    const { caller } = ctx;
    if (args.bloodGroup === 'not_sure') return {};
    const settings = await getSettings(ctx);
    if (!settings.features.duplicateWarning) return {};
    const now = Date.now();
    const candidates = await openRequestsAlike(
      ctx,
      { isDemo: caller.isDemo, bloodGroup: args.bloodGroup, hospitalId: args.hospitalId, upazilaId: args.upazilaId },
      duplicateWindowStart(now, settings),
    );
    const match = newestDuplicate(
      { isDemo: caller.isDemo, ...args },
      candidates.map((r) => ({ ...duplicateFacts(r), row: r })),
      now,
      settings,
    )?.row;
    if (!match) return {};
    const names = await requestPlaceNames(ctx, match);
    return {
      match: {
        slug: match.publicSlug,
        hospitalName: match.hospitalId ? names.place : names.area,
        createdAt: match._creationTime,
        ...(match.requesterId === caller.profile._id ? { requestId: match._id } : {}),
      },
    };
  },
});

/**
 * `requests.merge` (F-707, SCR-V03, Q-076) — a volunteer (or an admin) joins `from` to `into`, two open requests for the
 * same patient on their board: the same area, group, component and place (`rules/duplicates.ts` `mergeBlocker`). What
 * moves and who is told: `_lib/duplicates.ts` `mergeRequests`. Not found while `features.duplicateWarning` is off.
 */
export const merge = volunteerMutation({
  args: { fromId: v.id('requests'), intoId: v.id('requests') },
  handler: async (ctx, { fromId, intoId }) => {
    const { caller } = ctx;
    const settings = await getSettings(ctx);
    if (!settings.features.duplicateWarning) throw appError('ERR_NOT_FOUND');
    const { request: from } = await caseRequest(ctx, fromId, caller);
    const { request: into } = await caseRequest(ctx, intoId, caller);
    const blocker = mergeBlocker(duplicateFacts(from), duplicateFacts(into));
    if (blocker === 'closed') throw appError('ERR_REQUEST_CLOSED');
    const bloodGroup = into.bloodGroup;
    if (blocker !== null || bloodGroup === 'not_sure') throw appError('ERR_FORBIDDEN');
    await mergeRequests(ctx, { from, into, bloodGroup, caller, settings, now: Date.now() });
    return null;
  },
});

/**
 * `requests.publicView` (SCR-P02, `/r/<slug>`, Q-076) — the anonymised request: what is needed, the hospital (or only
 * the thana — never typed text), by when, its status. **No people data.** Visitors and real accounts see real
 * requests; a practice account sees practice ones (CLAUDE.md rule 6). A hidden request, or any request while
 * `features.duplicateWarning` and `features.sharedLinks` are both off, is not found. A merged request shows the one it
 * joined (`slug` is that one's).
 */
export const publicView = publicQuery({
  args: { slug: v.string() },
  handler: async (ctx, { slug }) => {
    const viewer = await publicViewer(ctx);
    const link = await linkedPost(ctx, slug, viewer.practice, 'any');
    const { sharedLinks } = await getSetting(ctx, 'features');
    // `sharedLinks`: whether "I can help" and the report link show (F-1002, Q-077). `ownRequestId`: the viewer's own
    // request behind the link — they get "Your request" instead (nobody answers or reports their own request).
    return {
      ...(await publicFacts(ctx, link.request)),
      sharedLinks,
      ownRequestId: ownLinked(link, viewer.profileId),
    };
  },
});

/**
 * For `GET /public/request/<slug>` (the link preview, Q-077 #6): a real request's public facts while
 * `features.sharedLinks` is on — never a practice, hidden or unknown one (null → 404). Internal: only the route reads it.
 */
export const linkPreview = internalQuery({
  args: { slug: v.string() },
  handler: async (ctx, { slug }): Promise<PublicFacts | null> => {
    const request = await findLinkedRequest(ctx, slug, false, 'sharedLinks');
    return request ? await publicFacts(ctx, request) : null;
  },
});

/**
 * The viewer of a public page: their profile when signed in, and whether they see practice requests (a practice account
 * while the practice area is on). Visitors see real ones.
 */
async function publicViewer(ctx: QueryCtx): Promise<{ profileId: Id<'profiles'> | null; practice: boolean }> {
  const authUserId = await getAuthUserId(ctx);
  if (!authUserId) return { profileId: null, practice: false };
  const profile = await ctx.db
    .query('profiles')
    .withIndex('by_authUserId', (q) => q.eq('authUserId', authUserId))
    .unique();
  const practice = (await practiceAccountOff(ctx, authUserId, profile)) ? false : (profile?.isDemo ?? false);
  return { profileId: profile?._id ?? null, practice };
}

/**
 * `requests.shareInfo` (SCR-M05, F-1005, Q-077) — what the owner shares, at once: the link `/r/<slug>` and the text
 * (`share.template`) while the request still asks for help (`live`). `covered`: every bag is arranged, so there is
 * nothing to ask for; `closed`: closed. **Never a phone number**: "Add my number" is added by the app. The picture
 * comes from `shareCard` (slower). Not found while `features.sharedLinks` is off, or for someone else's request.
 */
export const shareInfo = memberQuery({
  args: { requestId: v.id('requests'), lang },
  handler: async (
    ctx,
    { requestId, lang: language },
  ): Promise<{ state: 'live'; text: string; link: string } | { state: 'covered' | 'closed' }> => {
    const request = await ownSharedRequest(ctx, requestId, ctx.caller.profile._id);
    if (request.status !== 'live') return { state: request.status };
    const facts = await publicFacts(ctx, request);
    const link = shareLink(siteUrl(), facts.slug);
    return { state: 'live', text: shareText(facts, link, language), link };
  },
});

/**
 * `requests.shareCard` (SCR-M05, F-1002, F-1005, Q-077) — the appeal card for the owner's request while it asks for
 * help: a signed Cloudinary URL, or null when Cloudinary is not set up or fails (the text and link still work).
 * Covered or closed: ERR_REQUEST_CLOSED.
 */
export const shareCard = memberAction({
  args: { requestId: v.id('requests'), lang },
  handler: async (ctx, { requestId, lang: language }): Promise<{ imageUrl: string | null }> => {
    const facts: PublicFacts = await ctx.runQuery(internal.requests.shareFacts, {
      requestId,
      profileId: ctx.caller.profile._id,
    });
    const config = cloudinaryConfig();
    const link = shareLink(siteUrl(), facts.slug);
    const imageUrl = config
      ? await ensureCard(config, cardLines(facts, link, language), siteUrl(), fetch, Date.now())
      : null;
    return { imageUrl };
  },
});

/** For `shareCard`: the caller's own request that still asks for help, as public facts. */
export const shareFacts = internalQuery({
  args: { requestId: v.id('requests'), profileId: v.id('profiles') },
  handler: async (ctx, { requestId, profileId }): Promise<PublicFacts> => {
    const request = await sharedRequest(ctx, requestId, profileId);
    return await publicFacts(ctx, request);
  },
});

/** `requests.markShared` (SCR-M05, Q-077) — the owner shared or copied: event `request_shared{how, withNumber}`. */
export const markShared = memberMutation({
  args: {
    requestId: v.id('requests'),
    how: v.union(v.literal('share'), v.literal('copyLink'), v.literal('copyText')),
    withNumber: v.boolean(),
  },
  handler: async (ctx, { requestId, how, withNumber }) => {
    const request = await sharedRequest(ctx, requestId, ctx.caller.profile._id);
    await logEvent(ctx, {
      name: 'request_shared',
      isDemo: request.isDemo,
      requestId,
      actorRole: ctx.caller.role,
      props: { how, withNumber },
    });
    return null;
  },
});

/** The caller's own request while `features.sharedLinks` is on and no moderator hid it; else not found. */
async function ownSharedRequest(ctx: QueryCtx, requestId: Id<'requests'>, profileId: Id<'profiles'>) {
  const { sharedLinks } = await getSetting(ctx, 'features');
  const request = await ctx.db.get(requestId);
  if (!sharedLinks || !request || request.requesterId !== profileId || request.hiddenByModerator) {
    throw appError('ERR_NOT_FOUND');
  }
  return request;
}

/** `ownSharedRequest`, only while it still asks for help: covered or closed → ERR_REQUEST_CLOSED. */
async function sharedRequest(ctx: QueryCtx, requestId: Id<'requests'>, profileId: Id<'profiles'>) {
  const request = await ownSharedRequest(ctx, requestId, profileId);
  if (request.status !== 'live') throw appError('ERR_REQUEST_CLOSED');
  return request;
}

/**
 * `requests.close` (F-501, SCR-M03, SCR-V03) — "All bags arranged" or "No longer needed" (`_lib/requestLifecycle.ts`:
 * who is told, contact details S-18 days from now). The family, the volunteer who claimed it, or an admin (specs §6.3).
 */
export const close = memberMutation({
  args: { requestId: v.id('requests'), reason: v.union(v.literal('fulfilled'), v.literal('not_needed')) },
  handler: async (ctx, { requestId, reason }) => {
    const { caller } = ctx;
    const request = await closableRequest(ctx, requestId, caller);
    if (request.status === 'closed') throw appError('ERR_REQUEST_CLOSED');
    const settings = await getSettings(ctx);
    await closeRequest(ctx, { request, reason, actorRole: caller.role, settings, now: Date.now() });
    return null;
  },
});

/**
 * `requests.update` (F-501) — "Need more bags" on SCR-M03, and a new needed-by or note (no screen changes those yet).
 * More bags: standby donors move up first, and a covered request that is short again searches on at once (the next
 * wave, or after the last one the escalation). Fewer bags never removes a confirmed donor. A new needed-by sets the
 * urgency for later waves and moves auto-close, the "Still coming?" check before it and the contact expiry (Q-032).
 */
export const update = memberMutation({
  args: {
    requestId: v.id('requests'),
    unitsNeeded: v.optional(v.number()),
    neededBy: v.optional(v.number()),
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { caller } = ctx;
    const request = await ownRequest(ctx, args.requestId, caller);
    if (request.status === 'closed') throw appError('ERR_REQUEST_CLOSED');
    const now = Date.now();
    const unitsNeeded = args.unitsNeeded === undefined ? request.unitsNeeded : must(checkUnits(args.unitsNeeded));
    const neededBy = args.neededBy === undefined ? request.neededBy : must(checkNeededBy(args.neededBy, now));
    const note = args.note === undefined ? request.note : must(checkNote(args.note));
    if (unitsNeeded === request.unitsNeeded && neededBy === request.neededBy && note === request.note) return null;

    const changes = {
      unitsNeeded,
      neededBy,
      note,
      ...(neededBy !== request.neededBy ? { urgency: urgencyOf(neededBy, now) } : {}),
    };
    await ctx.db.patch(request._id, changes);
    if (note !== request.note && note) {
      await ctx.scheduler.runAfter(0, internal.flags.checkRequest, { requestId: request._id, farming: false });
    }
    const updated: Doc<'requests'> = { ...request, ...changes };
    const settings = await getSettings(ctx);
    if (neededBy !== request.neededBy) await neededByMoved(ctx, { before: request, after: updated, settings, now });
    if (unitsNeeded > request.unitsNeeded) {
      await moreBagsNeeded(ctx, updated, request.status === 'covered', settings, now);
    } else {
      await syncCoverage(ctx, updated);
    }
    await logEvent(ctx, {
      name: 'request_updated',
      isDemo: request.isDemo,
      requestId: request._id,
      actorRole: caller.role,
      props: { units: unitsNeeded, unitsBefore: request.unitsNeeded, neededByMoved: neededBy !== request.neededBy },
    });
    return null;
  },
});

/**
 * `requests.reopen` (SCR-M03, S-34, Q-032) — a request the family closed themselves, within S-34 and before needed-by.
 * It starts again like a new request (§6.6 `startRequest`: wave 1 for donors not yet alerted, the helpline check):
 * standby donors move up first; after "No longer needed" each confirmed donor — told they were not needed — is asked
 * "Still coming?" at once; contact details show again under the open-request rule.
 */
export const reopen = memberMutation({
  args: { requestId: v.id('requests') },
  handler: async (ctx, { requestId }) => {
    const { caller } = ctx;
    const request = await ownRequest(ctx, requestId, caller);
    if (request.status !== 'closed') return null;
    const settings = await getSettings(ctx);
    const now = Date.now();
    if (!canReopen(request, now, settings)) throw appError('ERR_REQUEST_CLOSED');

    // The volunteer who had claimed it keeps the claim only while they can still act on it (approved, active).
    const keepClaim = await claimHolds(ctx, request.claimedByVolunteerId);
    const reset = {
      status: 'live' as const,
      closeReason: undefined,
      closedAt: undefined,
      wave: 0,
      nextWaveAt: undefined,
      escalatedAt: undefined,
      zeroEligibleAtPublish: false,
      fallbackShown: false,
      volunteerShownIds: [],
      liveSince: now,
      ...(keepClaim ? {} : { claimedByVolunteerId: undefined }),
    };
    await ctx.db.patch(request._id, reset);
    if (keepClaim) await countClaim(ctx, request.claimedByVolunteerId, 1);
    const opened: Doc<'requests'> = { ...request, ...reset };
    await moveSlotRevealExpiry(ctx, {
      requestId: request._id,
      expiresAt: contactExpiry(opened, now, settings),
      now,
      direction: 'later',
    });
    if (request.closeReason === 'not_needed') {
      const confirmed = await ctx.db
        .query('responses')
        .withIndex('by_request_state', (q) => q.eq('requestId', request._id).eq('state', 'confirmed'))
        .collect();
      for (const response of confirmed)
        await ctx.scheduler.runAfter(0, internal.lifecycle.stillComingCheck, { responseId: response._id, at: now });
    }
    const current = await promoteStandby(ctx, opened, settings, now);
    if (current.status === 'live') await ctx.scheduler.runAfter(0, internal.matching.startRequest, { requestId });
    await logEvent(ctx, {
      name: 'request_updated',
      isDemo: request.isDemo,
      requestId: request._id,
      actorRole: caller.role,
      props: { reopened: true, closedAs: request.closeReason ?? null },
    });
    return null;
  },
});

/**
 * `requests.markDonorNotResponding` (SCR-M03) — the family can't reach a confirmed donor: the response becomes
 * `not_responding` (the donor stays on the family's list with their number, in case they call), the donor's no-show
 * count grows (S-37, ranking only — PRD §5.5), and the place goes to the first standby donor or the search runs again
 * (`_lib/slots.ts`, Q-031). A repeated tap, or one on a closed request, changes nothing.
 */
export const markDonorNotResponding = memberMutation({
  args: { requestId: v.id('requests'), responseId: v.id('responses') },
  handler: async (ctx, { requestId, responseId }) => {
    const { caller } = ctx;
    const request = await ownRequest(ctx, requestId, caller);
    const response = await ctx.db.get(responseId);
    if (!response || response.requestId !== request._id) throw appError('ERR_NOT_FOUND');
    if (response.state !== 'confirmed' || request.status === 'closed') return null;
    const settings = await getSettings(ctx);
    const now = Date.now();
    await ctx.db.patch(responseId, { state: 'not_responding' });
    await endTrip(ctx, response, 'withdrew');
    const donorProfile = await ctx.db.get(response.donorProfileId);
    if (donorProfile) {
      await ctx.db.patch(donorProfile._id, { noShowAt: withNoShow(donorProfile.noShowAt, now, settings) });
    }
    await logEvent(ctx, {
      name: 'donor_not_responding_marked',
      isDemo: request.isDemo,
      requestId: request._id,
      actorRole: caller.profile.role,
    });
    await replaceDonor(ctx, request, settings, now, false);
    return null;
  },
});
