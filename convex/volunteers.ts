/**
 * Volunteers — specs §6.4 `volunteers.apply`, `getMine`, `setOnDuty`, `setAreas`, `board`, `getRequest`, `openCase`,
 * `claim`, `unclaim` (SCR-V01–V03, stories V01, V02, V09, PRD §3.2, §3.3).
 *
 * Anyone with a verified phone may apply; an admin approves (SCR-A04). Applying again after a rejection, or while still
 * pending, replaces the answers and keeps the application pending; an approved volunteer changes areas on SCR-V02.
 * Consent to show the first name and number while on duty is part of the current legal version, like the donor's
 * health consent (Q-018).
 */
import { DAY, HOUR } from '@convex-dev/rate-limiter';
import { paginationOptsValidator } from 'convex/server';
import { v } from 'convex/values';

import { scrubText } from '../src/lib/scrub';
import type { Doc, Id } from './_generated/dataModel';
import type { QueryCtx } from './_generated/server';
import { activeAdmins } from './_lib/admins';
import { applicationReviewText, volunteerAskText } from './_lib/alertText';
import { writeAudit } from './_lib/audit';
import { hasRole, memberMutation, memberQuery, volunteerMutation, volunteerQuery, type Caller } from './_lib/auth';
import { blockedEitherWay } from './_lib/blocks';
import { isLiveNow } from './_lib/donors';
import { duplicateFacts, openRequestsAlike } from './_lib/duplicates';
import { appError, validationError } from './_lib/errors';
import { logEvent } from './_lib/events';
import { practiceAccountByAuthUser } from './_lib/practice';
import { sendAlert } from './_lib/push';
import { rateLimitedError, rateLimiter } from './_lib/rateLimits';
import { heldByVolunteer, progressOf, requestBasics, searchStart, volunteerPosted } from './_lib/requestFacts';
import { requestPlaceNames, type Named } from './_lib/requestPlace';
import { volunteerSlip } from './_lib/slips';
import { getSettings } from './_lib/settings';
import { caseContactFor, revealCaseContact, revealPhone } from './_lib/visibility';
import {
  areaPlaces,
  boardDistricts,
  caseRequest,
  checkAreaIds,
  countClaim,
  volunteerProfileOf,
} from './_lib/volunteers';
import { escalateAfterRelease, recentAlerts } from './matching';
import { compareBoard, onBoard, type BoardRow } from './rules/board';
import type { BloodGroup } from './rules/compatibility';
import {
  askRefusal,
  compareResults,
  eligibleNow,
  inResults,
  lastActiveHour,
  SEARCH_RESULTS_MAX,
  searchableGroup,
  searchableGroups,
  type SearchDonor,
  type SearchRequest,
} from './rules/donorSearch';
import { mergeSuggestions } from './rules/duplicates';
import { distanceKm } from './rules/places';
import { verifiedOnlyApplies } from './rules/ranking';
import { contactExpiry } from './rules/responses';
import type { Settings } from './rules/settings';
import { checkMotivation, checkShortText, type Checked } from './rules/validation';
import { bloodGroup, component, requestGroup } from './schema';

function valueOf<T>(checked: Checked<T>): T {
  if (!checked.ok) throw validationError(checked.error);
  return checked.value;
}

/** SCR-V01 / SCR-V02: the caller's application or volunteer profile; null before applying. Never a phone number. */
export const getMine = memberQuery({
  args: {},
  handler: async (ctx) => {
    const volunteer = await volunteerProfileOf(ctx, ctx.caller.profile._id);
    if (!volunteer) return null;
    return {
      status: volunteer.status,
      areas: await areaPlaces(ctx, volunteer),
      institution: volunteer.institution ?? null,
      motivation: volunteer.motivation,
      onDuty: volunteer.onDuty,
      onDutySince: volunteer.onDutySince ?? null,
      /** `volunteer.apply.rejected` shows it; only a rejection has one to show. */
      reviewReason: volunteer.status === 'rejected' ? (volunteer.reviewReason ?? null) : null,
    };
  },
});

/** The review reason the system records for a practice volunteer (Q-060). */
const PRACTICE_REVIEW = 'practice account';

/**
 * SCR-V01 "Send application". A practice account made with the volunteer role (Q-060) is approved at once by the
 * system — the phone still goes through the real steps (areas, number-display consent) — so no admin is alerted.
 */
export const apply = memberMutation({
  args: {
    upazilaIds: v.array(v.id('places')),
    districtIds: v.array(v.id('places')),
    institution: v.optional(v.string()),
    motivation: v.string(),
    consentVersion: v.string(),
  },
  handler: async (ctx, args) => {
    const { profile, isDemo } = ctx.caller;
    if (!profile.phoneVerified) throw appError('ERR_PHONE_NOT_VERIFIED');
    const { upazilaIds, districtIds } = await checkAreaIds(ctx, args.upazilaIds, args.districtIds);
    const motivation = valueOf(checkMotivation(args.motivation));
    const institution = valueOf(checkShortText(args.institution, 'institution'));
    const settings = await getSettings(ctx);
    if (args.consentVersion !== settings.consentVersion) throw appError('ERR_CONSENT_REQUIRED');

    const existing = await volunteerProfileOf(ctx, profile._id);
    // An approved volunteer changes areas on SCR-V02; an old copy of this screen changes nothing.
    if (existing?.status === 'approved') return null;

    const now = Date.now();
    const practice = profile.practiceId ? await practiceAccountByAuthUser(ctx, profile.authUserId) : null;
    const approveNow = isDemo && practice?.role === 'volunteer';
    const answers = {
      upazilaIds,
      districtIds,
      institution,
      motivation,
      numberDisplayConsentAt: now,
    };
    const review = approveNow
      ? { status: 'approved' as const, reviewedAt: now, reviewReason: PRACTICE_REVIEW }
      : { status: 'pending' as const };
    if (existing) {
      await ctx.db.patch(existing._id, {
        ...answers,
        onDuty: false,
        onDutySince: undefined,
        reviewedBy: undefined,
        reviewedAt: undefined,
        reviewReason: undefined,
        ...review,
      });
    } else {
      await ctx.db.insert('volunteerProfiles', {
        profileId: profile._id,
        upazilaIds,
        districtIds,
        ...(institution !== undefined ? { institution } : {}),
        motivation,
        numberDisplayConsentAt: now,
        onDuty: false,
        activeClaims: 0,
        isDemo,
        ...review,
      });
    }

    const accepted = await ctx.db
      .query('consents')
      .withIndex('by_profile_kind', (q) => q.eq('profileId', profile._id).eq('kind', 'volunteer_number_display'))
      .collect();
    if (!accepted.some((row) => row.version === args.consentVersion)) {
      await ctx.db.insert('consents', {
        profileId: profile._id,
        kind: 'volunteer_number_display',
        version: args.consentVersion,
        lang: profile.language,
        acceptedAt: now,
      });
    }

    if (approveNow) {
      if (profile.role === 'member') await ctx.db.patch(profile._id, { role: 'volunteer' });
      await writeAudit(ctx, {
        actor: 'system',
        isDemo: true,
        action: 'volunteer_reviewed',
        targetType: 'profile',
        targetId: profile._id,
        reason: PRACTICE_REVIEW,
        meta: { decision: 'approve' },
      });
    }

    // The admins hear of an application once; editing a pending one does not alert them again. A practice volunteer
    // was approved above, so there is nothing for them to review.
    if (existing?.status !== 'pending') {
      for (const admin of approveNow ? [] : await activeAdmins(ctx, isDemo)) {
        if (admin._id === profile._id) continue;
        await sendAlert(ctx, {
          recipientId: admin._id,
          template: 'NTF-17',
          ...applicationReviewText(admin.language),
          url: '/admin/people',
          androidChannel: 'updates',
          isDemo,
        });
      }
      await logEvent(ctx, {
        name: 'volunteer_applied',
        isDemo,
        actorRole: profile.role,
        props: { upazilas: upazilaIds.length, districts: districtIds.length, again: existing !== null },
      });
    }
    return null;
  },
});

/** The caller's approved volunteer row, or ERR_FORBIDDEN (an admin who never applied has no areas to cover). */
async function approvedVolunteer(ctx: QueryCtx, profileId: Id<'profiles'>) {
  const volunteer = await volunteerProfileOf(ctx, profileId);
  if (volunteer?.status !== 'approved') throw appError('ERR_FORBIDDEN');
  return volunteer;
}

/**
 * SCR-V02 / SCR-M01 duty switch (F-702, story V09). Going on duty needs a verified number, because that is what
 * families are shown (Q-044). Switching to the state it is already in changes nothing.
 */
export const setOnDuty = volunteerMutation({
  args: { onDuty: v.boolean() },
  handler: async (ctx, { onDuty }) => {
    const { profile, isDemo } = ctx.caller;
    const volunteer = await approvedVolunteer(ctx, profile._id);
    if (volunteer.onDuty === onDuty) return null;
    if (onDuty && !profile.phoneVerified) throw appError('ERR_PHONE_NOT_VERIFIED');
    await ctx.db.patch(volunteer._id, { onDuty, onDutySince: onDuty ? Date.now() : undefined });
    await logEvent(ctx, { name: 'volunteer_duty_changed', isDemo, actorRole: profile.role, props: { onDuty } });
    return null;
  },
});

/** SCR-V02 "Edit areas" (`/volunteer/areas`, Q-044): the same area rules as the application (VAL-16). */
export const setAreas = volunteerMutation({
  args: { upazilaIds: v.array(v.id('places')), districtIds: v.array(v.id('places')) },
  handler: async (ctx, args) => {
    const volunteer = await approvedVolunteer(ctx, ctx.caller.profile._id);
    await ctx.db.patch(volunteer._id, await checkAreaIds(ctx, args.upazilaIds, args.districtIds));
    return null;
  },
});

/** The claim chip ("Nusrat is on it"): whether it is unclaimed, mine or someone else's, and the claimer's first name. */
async function claimOf(
  ctx: QueryCtx,
  request: Doc<'requests'>,
  mineId: Id<'volunteerProfiles'> | null,
): Promise<{ state: 'none' | 'mine' | 'other'; firstName: string | null }> {
  if (request.claimedByVolunteerId === undefined) return { state: 'none', firstName: null };
  const claimer = await ctx.db.get(request.claimedByVolunteerId);
  const profile = claimer ? await ctx.db.get(claimer.profileId) : null;
  return { state: request.claimedByVolunteerId === mineId ? 'mine' : 'other', firstName: profile?.firstName ?? null };
}

const boardFilters = v.object({
  group: v.union(requestGroup, v.null()),
  component: v.union(component, v.null()),
  claim: v.union(v.literal('unclaimed'), v.literal('mine'), v.literal('all')),
  text: v.string(),
});

/**
 * `volunteers.board` (SCR-V02 item 2, F-703, story V02): the open requests (searching or covered) in the districts the
 * volunteer covers, "Not sure" included, filtered and in board order (`rules/board.ts`). Never a phone number.
 * The cursor is a position in that order (Q-046) — the screen asks for a longer page to see more.
 */
export const board = volunteerQuery({
  args: { filters: boardFilters, paginationOpts: paginationOptsValidator },
  handler: async (ctx, { filters, paginationOpts }) => {
    const { profile, isDemo } = ctx.caller;
    const volunteer = await volunteerProfileOf(ctx, profile._id);
    if (volunteer?.status !== 'approved') throw appError('ERR_FORBIDDEN');
    const { waveCount, features } = await getSettings(ctx);
    const rows: { row: BoardRow; request: Doc<'requests'>; names: { place: Named; area: Named } }[] = [];
    for (const districtId of await boardDistricts(ctx, volunteer)) {
      for (const status of ['live', 'covered'] as const) {
        const open = await ctx.db
          .query('requests')
          .withIndex('by_status_district', (q) =>
            q.eq('isDemo', isDemo).eq('status', status).eq('districtId', districtId),
          )
          .collect();
        for (const request of open) {
          if (request.hiddenByModerator) continue;
          const names = await requestPlaceNames(ctx, request);
          const claim =
            request.claimedByVolunteerId === undefined
              ? 'none'
              : request.claimedByVolunteerId === volunteer._id
                ? 'mine'
                : 'other';
          const row: BoardRow = {
            status,
            urgency: request.urgency,
            bloodGroup: request.bloodGroup,
            component: request.component,
            waitingFrom: request.unitsConfirmed === 0 ? searchStart(request) : null,
            neededBy: request.neededBy,
            claim,
            names: [names.place.en, names.place.bn, names.area.en, names.area.bn],
          };
          if (onBoard(row, filters)) rows.push({ row, request, names });
        }
      }
    }
    rows.sort((a, b) => compareBoard(a.row, b.row));
    const parsed = Number(paginationOpts.cursor ?? 0);
    const start = Number.isInteger(parsed) && parsed > 0 ? parsed : 0;
    // The whole board is read anyway; "Show more" asks for a longer page, so a page is as long as asked (Q-051).
    const end = start + Math.max(1, paginationOpts.numItems);
    const page = [];
    for (const { row, request, names } of rows.slice(start, end)) {
      page.push({
        requestId: request._id,
        status: request.status,
        urgency: request.urgency,
        bloodGroup: request.bloodGroup,
        component: request.component,
        unitsNeeded: request.unitsNeeded,
        unitsConfirmed: request.unitsConfirmed,
        place: names.place,
        area: names.area,
        /** No confirmed donor since then ("Waiting 12 min"); null once one is confirmed. */
        waitingSince: row.waitingFrom,
        neededBy: request.neededBy,
        wave: request.wave,
        waveCount,
        claim: await claimOf(ctx, request, volunteer._id),
        verified: request.verifiedBadge,
        phoneVerified: request.contactPhoneVerified,
        volunteerPosted: volunteerPosted(request),
        /** A slip photo waiting for a volunteer's check (while `features.slips` is on, Q-081). */
        slipPending: features.slips && request.slipStatus === 'pending',
      });
    }
    return { page, isDone: end >= rows.length, continueCursor: String(Math.min(end, rows.length)) };
  },
});

/**
 * `volunteers.getRequest` (SCR-V03): the request card, the family's first name (and number once the case is open,
 * `caseContactFor`), search progress, confirmed donors' first names only, and the claim. A closed request stays
 * readable, without the number.
 */
export const getRequest = volunteerQuery({
  args: { requestId: v.id('requests') },
  handler: async (ctx, { requestId }) => {
    const { caller } = ctx;
    const { request, volunteer } = await caseRequest(ctx, requestId, caller);
    const now = Date.now();
    const [names, responses, requester, settings] = await Promise.all([
      requestPlaceNames(ctx, request),
      ctx.db
        .query('responses')
        .withIndex('by_request_state', (q) => q.eq('requestId', request._id))
        .collect(),
      ctx.db.get(request.requesterId),
      getSettings(ctx),
    ]);
    const confirmedDonors = [];
    for (const response of responses
      .filter((r) => r.state === 'confirmed')
      .sort((a, b) => (a.confirmedAt ?? 0) - (b.confirmedAt ?? 0))) {
      const donor = await ctx.db.get(response.donorId);
      if (donor) confirmedDonors.push({ firstName: donor.firstName });
    }
    // "Candidates already asked" (specs §6.4): donors a volunteer asked, first names only, oldest first. A donor who
    // answered from a shared link is also wave 0, but no volunteer asked them (Q-077).
    const asked = [];
    const byVolunteer = responses.filter((r) => r.viaVolunteerId !== undefined);
    for (const response of byVolunteer.sort((a, b) => a.notifiedAt - b.notifiedAt)) {
      const donor = await ctx.db.get(response.donorId);
      if (donor) asked.push({ donorProfileId: response.donorProfileId, firstName: donor.firstName });
    }
    const district = await ctx.db.get(request.districtId);
    const claim = await claimOf(ctx, request, volunteer?._id ?? null);
    const open = request.status !== 'closed';
    const canMerge = open && !request.hiddenByModerator && settings.features.duplicateWarning;
    const phone = requester ? await caseContactFor(ctx, caller.profile, request, now) : undefined;
    // A report about the family needs a link to them: the claim, or the case opened (`reports.ts` linkOf).
    const opened = (
      await ctx.db
        .query('contactReveals')
        .withIndex('by_viewer_request', (q) => q.eq('viewerId', caller.profile._id).eq('requestId', request._id))
        .collect()
    ).some((r) => r.subjectId === request.requesterId && r.reason === 'volunteer_case');
    return {
      practice: request.isDemo,
      request: { ...requestBasics(request, names), note: request.note ? scrubText(request.note) : null },
      progress: progressOf(responses),
      wave: request.wave,
      waveCount: settings.waveCount,
      nextWaveAt: request.nextWaveAt ?? null,
      confirmedDonors,
      asked,
      /** Find donors' area choices: the request's thana (the default) or its whole district. */
      searchArea: {
        upazilaId: request.upazilaId,
        districtId: request.districtId,
        thana: names.area,
        district: { en: district?.nameEn ?? '', bn: district?.nameBn ?? '' },
      },
      requester: requester
        ? {
            profileId: requester._id,
            /** Null while a volunteer's post is not taken over yet: the number is the family's (Q-080). */
            firstName: heldByVolunteer(request) ? null : requester.firstName,
            phone: phone ?? null,
            /** Contact details are paused after a report (`revealsFrozen`). */
            paused: request.revealsFrozen,
          }
        : null,
      claim,
      canClaim: open && volunteer !== null && claim.state === 'none',
      canClose: open && (claim.state === 'mine' || hasRole(caller.role, 'admin')),
      canReport: requester !== null && requester._id !== caller.profile._id && (claim.state === 'mine' || opened),
      /** "Possibly the same patient" (F-707, Q-076): requests that may be merged into this one; empty while off. */
      duplicates: canMerge ? await mergeCandidates(ctx, request, settings) : [],
      /** The hospital slip to check (item 5, Q-081): null without one, or while `slips` is off. */
      slip: settings.features.slips
        ? volunteerSlip(request, caller.profile._id, caller.profile.status === 'active')
        : null,
    };
  },
});

/** At most this many merge suggestions on SCR-V03 (Q-076 item 3) — a list length, not a rule number. */
const MERGE_SUGGESTIONS = 5;

/**
 * Open requests that could be merged into `request`: the same group, component and place, posted within S-31 hours of
 * it either side (`rules/duplicates.ts` `mergeSuggestions`), newest first — with what a volunteer needs to tell whether
 * it is the same patient (the case screen already shows the patient's name and ward).
 */
async function mergeCandidates(ctx: QueryCtx, request: Doc<'requests'>, settings: Settings) {
  const window = settings.duplicateWindowHours * HOUR;
  const rows = await openRequestsAlike(
    ctx,
    {
      isDemo: request.isDemo,
      bloodGroup: request.bloodGroup,
      hospitalId: request.hospitalId,
      upazilaId: request.upazilaId,
    },
    request._creationTime - window,
    request._creationTime + window,
  );
  const suggestions = mergeSuggestions(
    duplicateFacts(request),
    rows.map((row) => ({ ...duplicateFacts(row), row })),
    settings,
    MERGE_SUGGESTIONS,
  );
  const out = [];
  for (const { row } of suggestions) {
    const family = await ctx.db.get(row.requesterId);
    out.push({
      requestId: row._id,
      createdAt: row._creationTime,
      status: row.status,
      unitsNeeded: row.unitsNeeded,
      unitsConfirmed: row.unitsConfirmed,
      patientName: row.patientName ?? null,
      ward: row.ward ?? null,
      // A volunteer's post nobody took over yet (Q-080): the requester is the volunteer, not the family.
      familyFirstName: heldByVolunteer(row) ? null : (family?.firstName ?? null),
    });
  }
  return out;
}

/**
 * `volunteers.openCase` 📞 (SCR-V03 "Reveal number"): the family's number for the volunteer or admin on the case
 * (PRD §3.3), with the `volunteer_case` reveal and audit entry once per request (`_lib/visibility.ts`).
 */
export const openCase = volunteerMutation({
  args: { requestId: v.id('requests') },
  handler: async (ctx, { requestId }) => {
    const { request } = await caseRequest(ctx, requestId, ctx.caller);
    const settings = await getSettings(ctx);
    const requesterPhone = await revealCaseContact(ctx, {
      viewer: ctx.caller.profile,
      request,
      expiresAt: contactExpiry(request, Date.now(), settings),
    });
    return { requesterPhone };
  },
});

/**
 * `volunteers.claim` (SCR-V03 "I'm on it"): the request is the caller's to follow; it stops the escalation (F-704) and
 * counts in `activeClaims`. A request someone else claimed stays theirs — the screen shows who (Q-046).
 */
export const claim = volunteerMutation({
  args: { requestId: v.id('requests') },
  handler: async (ctx, { requestId }) => {
    const { caller } = ctx;
    const { request, volunteer } = await caseRequest(ctx, requestId, caller);
    if (!volunteer) throw appError('ERR_FORBIDDEN');
    if (request.status === 'closed') throw appError('ERR_REQUEST_CLOSED');
    if (request.claimedByVolunteerId !== undefined) return null;
    await ctx.db.patch(request._id, { claimedByVolunteerId: volunteer._id });
    await countClaim(ctx, volunteer._id, 1);
    await logEvent(ctx, { name: 'volunteer_claimed', isDemo: caller.isDemo, requestId, actorRole: caller.role });
    return null;
  },
});

/** `volunteers.unclaim` (SCR-V03 "Release"): only the volunteer who claimed it; the request is unclaimed again. */
export const unclaim = volunteerMutation({
  args: { requestId: v.id('requests') },
  handler: async (ctx, { requestId }) => {
    const { request, volunteer } = await caseRequest(ctx, requestId, ctx.caller);
    if (request.status === 'closed') throw appError('ERR_REQUEST_CLOSED');
    if (request.claimedByVolunteerId === undefined) return null;
    if (request.claimedByVolunteerId !== volunteer?._id) throw appError('ERR_FORBIDDEN');
    await ctx.db.patch(request._id, { claimedByVolunteerId: undefined });
    await countClaim(ctx, volunteer._id, -1);
    await escalateAfterRelease(ctx, request);
    return null;
  },
});

// ── Find donors (F-705, story V10, SCR-V03 item 4, Q-048) ────────────────

/**
 * The donor facts `rules/donorSearch.ts` reads; `live` is the whole live rule run again now. "Only verified requests"
 * counts only while slip checks are on (`verifiedOnlyApplies`, Q-087).
 */
function searchDonorOf(
  profile: Doc<'profiles'>,
  donor: Doc<'donorProfiles'>,
  live: boolean,
  alertsToday: number,
  settings: Settings,
): SearchDonor {
  return {
    gender: donor.gender,
    neverDonated: donor.neverDonated,
    ...(donor.lastDonationDate !== undefined ? { lastDonationDate: donor.lastDonationDate } : {}),
    ...(donor.lastDonationType !== undefined ? { lastDonationType: donor.lastDonationType } : {}),
    bloodGroup: donor.bloodGroup,
    live,
    availability: donor.availability,
    plateletOptIn: donor.plateletOptIn,
    dateOfBirth: profile.dateOfBirth,
    districtId: donor.districtId,
    upazilaId: donor.upazilaId,
    travelRange: donor.travelRange,
    verifiedRequestsOnly: verifiedOnlyApplies(donor.verifiedRequestsOnly, settings.features.slips),
    alertsToday,
    alertCapPerDay: donor.alertCapPerDay,
    quietStart: donor.quietStart,
    quietEnd: donor.quietEnd,
    urgentOverride: donor.urgentOverride,
  };
}

function searchRequestOf(request: Doc<'requests'>): SearchRequest {
  return {
    component: request.component,
    urgency: request.urgency,
    verified: request.verifiedBadge,
    districtId: request.districtId,
    upazilaId: request.upazilaId,
  };
}

/** Whether this donor may never be put in front of this request by this volunteer (themselves, the family, a block). */
async function keptApart(
  ctx: QueryCtx,
  donor: Doc<'donorProfiles'>,
  request: Doc<'requests'>,
  caller: Caller,
): Promise<boolean> {
  if (donor.profileId === request.requesterId || donor.profileId === caller.profile._id) return true;
  return (
    (await blockedEitherWay(ctx, donor.profileId, request.requesterId)) ||
    (await blockedEitherWay(ctx, donor.profileId, caller.profile._id))
  );
}

type SearchArea = { kind: 'thana'; upazilaId: Id<'places'> } | { kind: 'district'; districtId: Id<'places'> };

/** The area searched: a thana, else a district, else the request's thana (SCR-V03 default). */
async function searchArea(
  ctx: QueryCtx,
  args: { upazilaId?: Id<'places'>; districtId?: Id<'places'> },
  request: Doc<'requests'>,
): Promise<SearchArea> {
  // Only the request's own thana or its whole district (SCR-V03): the search is for this request, never a directory.
  if (args.upazilaId !== undefined) {
    if (args.upazilaId !== request.upazilaId) throw appError('ERR_FORBIDDEN');
    return { kind: 'thana', upazilaId: request.upazilaId };
  }
  if (args.districtId !== undefined) {
    if (args.districtId !== request.districtId) throw appError('ERR_FORBIDDEN');
    return { kind: 'district', districtId: request.districtId };
  }
  return { kind: 'thana', upazilaId: request.upazilaId };
}

/** A donor "Find donors" could show for this request: a compatible group, in the request's district. */
function inSearchReach(donor: Doc<'donorProfiles'>, request: Doc<'requests'>): boolean {
  return (
    donor.districtId === request.districtId && searchableGroup(donor.bloodGroup, request.bloodGroup, request.component)
  );
}

/** Donor rows of these groups in the area, live by the stored flag (by_upazila / by_match). */
async function donorsIn(
  ctx: QueryCtx,
  isDemo: boolean,
  groups: readonly BloodGroup[],
  area: SearchArea,
): Promise<Doc<'donorProfiles'>[]> {
  if (area.kind === 'thana') {
    const rows = await ctx.db
      .query('donorProfiles')
      .withIndex('by_upazila', (q) => q.eq('isDemo', isDemo).eq('live', true).eq('upazilaId', area.upazilaId))
      .collect();
    return rows.filter((row) => row.bloodGroup !== 'unknown' && groups.includes(row.bloodGroup));
  }
  const rows: Doc<'donorProfiles'>[] = [];
  for (const group of groups)
    rows.push(
      ...(await ctx.db
        .query('donorProfiles')
        .withIndex('by_match', (q) =>
          q.eq('isDemo', isDemo).eq('live', true).eq('bloodGroup', group).eq('districtId', area.districtId),
        )
        .collect()),
    );
  return rows;
}

/**
 * `volunteers.searchDonors` (SCR-V03 "Find donors"): donors for an open request — first name, group, thana, last active
 * (to the hour), eligibility, already asked, "can be called" and whether they may be asked now. **Never a number.**
 * Groups: compatible ones only (`searchableGroups`); the family, the volunteer and blocked donors never show. At most
 * `SEARCH_RESULTS_MAX`, best first. Only in the request's thana or district; `volunteerDonorSearchesPerHour` searches
 * an hour (30); each one audit-logged.
 */
export const searchDonors = volunteerMutation({
  args: {
    requestId: v.id('requests'),
    group: v.optional(bloodGroup),
    upazilaId: v.optional(v.id('places')),
    districtId: v.optional(v.id('places')),
    availableNow: v.boolean(),
    eligibleNow: v.boolean(),
    platelets: v.boolean(),
  },
  handler: async (ctx, args) => {
    const { caller } = ctx;
    const { request } = await caseRequest(ctx, args.requestId, caller);
    if (request.status === 'closed') throw appError('ERR_REQUEST_CLOSED');
    const area = await searchArea(ctx, args, request);
    const settings = await getSettings(ctx);
    const limit = await rateLimiter.limit(ctx, 'donorSearchPerHour', {
      key: caller.profile._id,
      config: { kind: 'fixed window', rate: settings.volunteerDonorSearchesPerHour, period: HOUR },
    });
    if (!limit.ok) throw rateLimitedError(limit.retryAfter);

    const now = Date.now();
    const wanted = searchRequestOf(request);
    const allowed = searchableGroups(request.bloodGroup, request.component);
    const groups = args.group === undefined ? allowed : allowed.filter((group) => group === args.group);
    const asked = new Set<string>(
      (
        await ctx.db
          .query('responses')
          .withIndex('by_request_donor', (q) => q.eq('requestId', request._id))
          .collect()
      ).map((response) => response.donorProfileId),
    );
    const thanas = new Map<string, Named>();
    const thanaName = async (upazilaId: Id<'places'>): Promise<Named> => {
      const known = thanas.get(upazilaId);
      if (known) return known;
      const thana = await ctx.db.get(upazilaId);
      const named = { en: thana?.nameEn ?? '', bn: thana?.nameBn ?? '' };
      thanas.set(upazilaId, named);
      return named;
    };

    const found = [];
    for (const donor of await donorsIn(ctx, request.isDemo, groups, area)) {
      const profile = donor.bloodGroup === 'unknown' ? null : await ctx.db.get(donor.profileId);
      if (!profile || donor.bloodGroup === 'unknown') continue;
      const facts = searchDonorOf(profile, donor, isLiveNow(profile, donor, now, settings), 0, settings);
      if (!inResults(facts, wanted, args, now, settings)) continue;
      if (await keptApart(ctx, donor, request, caller)) continue;
      const alreadyNotified = asked.has(donor._id);
      const alertsToday = alreadyNotified ? 0 : (await recentAlerts(ctx, donor.profileId, now)).alertsToday;
      found.push({
        donorProfileId: donor._id,
        firstName: profile.firstName,
        group: donor.bloodGroup,
        areaName: await thanaName(donor.upazilaId),
        lastActive: lastActiveHour(profile.lastActiveAt),
        eligible: eligibleNow(facts, request.component, now, settings),
        alreadyNotified,
        canBeCalled: donor.volunteersMayCall,
        canAsk: !alreadyNotified && askRefusal({ ...facts, alertsToday }, wanted, now, settings) === null,
        // "Any group" and "Not sure" have no exact group: every donor counts as one.
        exact:
          request.bloodGroup === donor.bloodGroup || request.bloodGroup === 'any' || request.bloodGroup === 'not_sure',
      });
    }
    found.sort(compareResults);

    await writeAudit(ctx, {
      actor: { profileId: caller.profile._id, role: caller.role },
      isDemo: caller.isDemo,
      action: 'volunteer_donor_search',
      targetType: 'request',
      targetId: request._id,
      meta: {
        group: args.group ?? null,
        area: area.kind,
        availableNow: args.availableNow,
        eligibleNow: args.eligibleNow,
        platelets: args.platelets,
        results: found.length,
      },
    });
    await logEvent(ctx, {
      name: 'volunteer_donor_search',
      isDemo: caller.isDemo,
      requestId: request._id,
      actorRole: caller.role,
      props: { results: found.length },
    });
    return found.slice(0, SEARCH_RESULTS_MAX).map(({ exact: _exact, ...shown }) => shown);
  },
});

/**
 * `volunteers.askDonor` (SCR-V03 "Ask"): a direct alert (NTF-02) to a donor the volunteer chose; the donor answers on the
 * usual screen and the normal flow follows (wave 0, `viaVolunteerId`). Asked already → nothing again. The donor's own
 * choices decide as for a wave (`askRefusal` → ERR_NOT_ELIGIBLE, the reason never naming a block); a donor the search
 * could not show (another district, a group that can't give) is "not available". `askDonorPerRequest` asks (10).
 */
export const askDonor = volunteerMutation({
  args: { requestId: v.id('requests'), donorProfileId: v.id('donorProfiles') },
  handler: async (ctx, { requestId, donorProfileId }) => {
    const { caller } = ctx;
    const { request } = await caseRequest(ctx, requestId, caller);
    if (request.status === 'closed') throw appError('ERR_REQUEST_CLOSED');
    const donor = await ctx.db.get(donorProfileId);
    const profile = donor && donor.isDemo === request.isDemo ? await ctx.db.get(donor.profileId) : null;
    if (!donor || !profile) throw appError('ERR_NOT_FOUND');
    const already = await ctx.db
      .query('responses')
      .withIndex('by_request_donor', (q) => q.eq('requestId', request._id).eq('donorProfileId', donor._id))
      .first();
    if (already) return null;

    const now = Date.now();
    const settings = await getSettings(ctx);
    const apart = !inSearchReach(donor, request) || (await keptApart(ctx, donor, request, caller));
    const refusal = apart
      ? 'not_available'
      : askRefusal(
          searchDonorOf(
            profile,
            donor,
            isLiveNow(profile, donor, now, settings),
            (await recentAlerts(ctx, donor.profileId, now)).alertsToday,
            settings,
          ),
          searchRequestOf(request),
          now,
          settings,
        );
    if (refusal !== null) throw appError('ERR_NOT_ELIGIBLE', { reason: refusal });
    const limit = await rateLimiter.limit(ctx, 'askDonorPerRequest', {
      key: request._id,
      config: { kind: 'fixed window', rate: settings.askDonorPerRequest, period: DAY },
    });
    if (!limit.ok) throw rateLimitedError(limit.retryAfter);

    await ctx.db.insert('responses', {
      requestId: request._id,
      donorProfileId: donor._id,
      donorId: profile._id,
      wave: 0,
      viaVolunteerId: caller.profile._id,
      state: 'notified',
      notifiedAt: now,
      callMode: donor.callMode,
      isDemo: request.isDemo,
    });
    const [{ place }, thana] = await Promise.all([requestPlaceNames(ctx, request), ctx.db.get(donor.upazilaId)]);
    const language = profile.language;
    await sendAlert(ctx, {
      recipientId: profile._id,
      template: 'NTF-02',
      requestId: request._id,
      ...volunteerAskText(
        {
          // Asked donors are live, and live donors know their group (`unknown` never gets here).
          bloodGroup:
            request.bloodGroup !== 'not_sure'
              ? request.bloodGroup
              : donor.bloodGroup === 'unknown'
                ? 'any'
                : donor.bloodGroup,
          component: request.component,
          place: place[language],
          units: request.unitsNeeded,
          neededBy: request.neededBy,
          km: thana ? distanceKm(thana, { lat: request.approxLat, lng: request.approxLng }) : 0,
        },
        language,
        now,
      ),
      url: `/alerts/${request._id}`,
      androidChannel: 'blood-requests',
      isDemo: request.isDemo,
    });
    await logEvent(ctx, {
      name: 'volunteer_asked_donor',
      isDemo: caller.isDemo,
      requestId: request._id,
      actorRole: caller.role,
    });
    return null;
  },
});

/**
 * `volunteers.revealOptInDonor` 📞 (SCR-V03 "Reveal number"): the number of a donor who chose "Volunteers may call me
 * directly in an emergency" (V10), with a typed reason (VAL-18) — a `volunteer_optin_call` reveal, audit entry and the
 * S-24 check (`_lib/visibility.ts`). Not opted in → ERR_FORBIDDEN; not on a closed request; not across a block.
 */
export const revealOptInDonor = volunteerMutation({
  args: { requestId: v.id('requests'), donorProfileId: v.id('donorProfiles'), reason: v.string() },
  handler: async (ctx, { requestId, donorProfileId, reason }) => {
    const { caller } = ctx;
    const { request } = await caseRequest(ctx, requestId, caller);
    if (request.status === 'closed') throw appError('ERR_REQUEST_CLOSED');
    const now = Date.now();
    const settings = await getSettings(ctx);
    const donor = await ctx.db.get(donorProfileId);
    const profile = donor && donor.isDemo === request.isDemo ? await ctx.db.get(donor.profileId) : null;
    if (!donor || !profile || !isLiveNow(profile, donor, now, settings)) throw appError('ERR_NOT_FOUND');
    if (!donor.volunteersMayCall || !inSearchReach(donor, request)) throw appError('ERR_FORBIDDEN');
    if (await blockedEitherWay(ctx, donor.profileId, caller.profile._id)) throw appError('ERR_BLOCKED');
    const phone = await revealPhone(ctx, {
      viewer: caller.profile,
      subject: profile,
      subjectRole: 'donor',
      requestId: request._id,
      reason: 'volunteer_optin_call',
      reasonText: reason,
      expiresAt: contactExpiry(request, now, settings),
    });
    await logEvent(ctx, {
      name: 'volunteer_revealed_optin_donor',
      isDemo: caller.isDemo,
      requestId: request._id,
      actorRole: caller.role,
    });
    return { phone };
  },
});
