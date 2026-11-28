/**
 * Volunteers — specs §6.4 `volunteers.apply`, `getMine`, `setOnDuty`, `setAreas`, `board`, `getRequest`, `openCase`,
 * `claim`, `unclaim` (SCR-V01–V03, stories V01, V02, V09, PRD §3.2, §3.3).
 *
 * Anyone with a verified phone may apply; an admin approves (SCR-A04). Applying again after a rejection, or while still
 * pending, replaces the answers and keeps the application pending; an approved volunteer changes areas on SCR-V02.
 * Consent to show the first name and number while on duty is part of the current legal version, like the donor's
 * health consent (Q-018).
 */
import { paginationOptsValidator } from 'convex/server';
import { v } from 'convex/values';

import { scrubText } from '../src/lib/scrub';
import type { Doc, Id } from './_generated/dataModel';
import type { QueryCtx } from './_generated/server';
import { activeAdmins } from './_lib/admins';
import { applicationReviewText } from './_lib/alertText';
import { hasRole, memberMutation, memberQuery, volunteerMutation, volunteerQuery, type Caller } from './_lib/auth';
import { appError, validationError } from './_lib/errors';
import { logEvent } from './_lib/events';
import { sendAlert } from './_lib/push';
import { progressOf, requestBasics, searchStart } from './_lib/requestFacts';
import { requestPlaceNames, type Named } from './_lib/requestPlace';
import { getSettings } from './_lib/settings';
import { caseContactFor, revealCaseContact } from './_lib/visibility';
import { areaPlaces, boardDistricts, checkAreaIds, countClaim, volunteerProfileOf } from './_lib/volunteers';
import { escalateAfterRelease } from './matching';
import { compareBoard, onBoard, type BoardRow } from './rules/board';
import { contactExpiry } from './rules/responses';
import { checkMotivation, checkShortText, type Checked } from './rules/validation';
import { component, requestGroup } from './schema';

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

/** SCR-V01 "Send application". */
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
    const answers = {
      upazilaIds,
      districtIds,
      institution,
      motivation,
      numberDisplayConsentAt: now,
    };
    if (existing) {
      await ctx.db.patch(existing._id, {
        ...answers,
        status: 'pending',
        onDuty: false,
        onDutySince: undefined,
        reviewedBy: undefined,
        reviewedAt: undefined,
        reviewReason: undefined,
      });
    } else {
      await ctx.db.insert('volunteerProfiles', {
        profileId: profile._id,
        upazilaIds,
        districtIds,
        ...(institution !== undefined ? { institution } : {}),
        motivation,
        numberDisplayConsentAt: now,
        status: 'pending',
        onDuty: false,
        activeClaims: 0,
        isDemo,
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

    // The admins hear of an application once; editing a pending one does not alert them again.
    if (existing?.status !== 'pending') {
      for (const admin of await activeAdmins(ctx, isDemo)) {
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

/**
 * A request a volunteer may work on (SCR-V03, opened from the board or NTF-07): in the caller's world, not hidden by
 * a moderator, in a district their board covers — any district for an admin. Others are simply not found.
 * `volunteer`: the caller's approved volunteer row (null for an admin who never applied).
 */
async function caseRequest(ctx: QueryCtx, requestId: Id<'requests'>, caller: Caller) {
  const request = await ctx.db.get(requestId);
  if (!request || request.isDemo !== caller.isDemo || request.hiddenByModerator) throw appError('ERR_NOT_FOUND');
  const own = await volunteerProfileOf(ctx, caller.profile._id);
  const volunteer = own?.status === 'approved' ? own : null;
  if (hasRole(caller.role, 'admin')) return { request, volunteer };
  if (!volunteer) throw appError('ERR_FORBIDDEN');
  if (!(await boardDistricts(ctx, volunteer)).includes(request.districtId)) throw appError('ERR_NOT_FOUND');
  return { request, volunteer };
}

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
    const { waveCount } = await getSettings(ctx);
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
    const end = start + Math.max(1, Math.min(paginationOpts.numItems, 100));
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
        slipPending: request.slipStatus === 'pending',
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
    const claim = await claimOf(ctx, request, volunteer?._id ?? null);
    const open = request.status !== 'closed';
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
      requester: requester
        ? {
            profileId: requester._id,
            firstName: requester.firstName,
            phone: phone ?? null,
            /** Contact details are paused after a report (`revealsFrozen`). */
            paused: request.revealsFrozen,
          }
        : null,
      claim,
      canClaim: open && volunteer !== null && claim.state === 'none',
      canClose: open && (claim.state === 'mine' || hasRole(caller.role, 'admin')),
      canReport: requester !== null && requester._id !== caller.profile._id && (claim.state === 'mine' || opened),
    };
  },
});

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
