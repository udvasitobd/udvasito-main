/**
 * Donors — specs §6.3 `donors.getMine`, `donors.upsert`, `donors.setAvailability`, `donors.confirmStillAvailable`,
 * `donors.updateSettings` (SCR-D01, SCR-D02, SCR-D05, stories D01, D05, D09, D11) and the hourly job that ends pauses
 * (§6.6, NTF-13).
 *
 * A donor profile is saved even when it cannot be live yet ("I don't know my group", phone not verified); `live`
 * follows `convex/rules/donor.ts` and only live donors are ever matched. Setting up again (to add the group, move,
 * or record a new donation date) uses `upsert` too; availability and alert settings survive it.
 */
import { v } from 'convex/values';

import { internal } from './_generated/api';
import type { Doc } from './_generated/dataModel';
import { internalMutation } from './_generated/server';
import { pauseEndedText } from './_lib/alertText';
import { donorMutation, memberMutation, memberQuery } from './_lib/auth';
import { donorLive, donorProfileOf, refreshDonorLive } from './_lib/donors';
import { appError, validationError } from './_lib/errors';
import { logEvent } from './_lib/events';
import { checkPlaceChain } from './_lib/places';
import { sendAlert } from './_lib/push';
import { requestPlaceNames } from './_lib/requestPlace';
import { getSetting, getSettings } from './_lib/settings';
import { pauseEndsAt } from './rules/availability';
import {
  DONATION_STATES,
  donatedGroup,
  donationDay,
  donationMilestones,
  historyPlace,
  isDonation,
  newestFirst,
} from './rules/donationHistory';
import { computeEligibility, type DonationHistory } from './rules/eligibility';
import { askStillAvailable } from './rules/reminders';
import { ALERT_CAP_RANGE } from './rules/settings';
import { dhakaDate, isClockTime } from './rules/time';
import {
  checkDonorChecklist,
  checkLastDonation,
  checkPauseUntil,
  checkShortText,
  type Checked,
} from './rules/validation';
import { bloodGroup, callMode, component } from './schema';

function valueOf<T>(checked: Checked<T>): T {
  if (!checked.ok) throw validationError(checked.error);
  return checked.value;
}

/** What SCR-D02 needs to fill the form again, and what SCR-D01 and SCR-D05 show. Never a phone number. */
function ownDonor(donor: Doc<'donorProfiles'>) {
  return {
    bloodGroup: donor.bloodGroup,
    gender: donor.gender,
    divisionId: donor.divisionId,
    districtId: donor.districtId,
    upazilaId: donor.upazilaId,
    areaText: donor.areaText ?? null,
    institution: donor.institution ?? null,
    travelRange: donor.travelRange,
    neverDonated: donor.neverDonated,
    lastDonationDate: donor.lastDonationDate ?? null,
    lastDonationType: donor.lastDonationType ?? null,
    plateletOptIn: donor.plateletOptIn,
    callMode: donor.callMode,
    availability: donor.availability,
    pausedUntil: donor.pausedUntil ?? null,
    hidden: donor.hidden,
    volunteersMayCall: donor.volunteersMayCall,
    verifiedRequestsOnly: donor.verifiedRequestsOnly,
    alertCapPerDay: donor.alertCapPerDay,
    quietStart: donor.quietStart,
    quietEnd: donor.quietEnd,
    urgentOverride: donor.urgentOverride,
  };
}

/**
 * SCR-D01: the caller's donor profile with eligibility and why it is not live; null before donor setup.
 * `askStillAvailable`: the status card asks "Still available to donate?" (F-505, Q-084; only while `reminders` is on).
 * `alertCapRange`: what SCR-D05's "Maximum alerts per day" allows (S-20's range, Q-087).
 */
export const getMine = memberQuery({
  args: {},
  handler: async (ctx) => {
    const donor = await donorProfileOf(ctx, ctx.caller.profile._id);
    if (!donor) return null;
    const state = await donorLive(ctx, ctx.caller.profile, donor);
    const { features, availabilityNudgeDays } = await getSettings(ctx);
    return {
      donor: ownDonor(donor),
      eligibleFrom: donor.eligibleFrom,
      eligibleFromPlatelets: donor.eligibleFromPlatelets,
      askStillAvailable:
        features.reminders && state.live && askStillAvailable(donor, Date.now(), availabilityNudgeDays),
      alertCapRange: ALERT_CAP_RANGE,
      ...state,
    };
  },
});

/** The answers that can hold "Yes, I donated": given while confirmed, kept when the donor was later marked or withdrew. */

/**
 * SCR-D06 (F-506, US-D12, Q-083): the donor's own confirmed donations, newest first, with the milestone badges and the
 * next eligible date. Only the donor themselves; a frozen account can still read it; practice and real never mix. Null
 * while `features.donorHistory` is off or before donor setup. Never a phone number, patient or ward.
 */
export const history = memberQuery({
  args: {},
  handler: async (ctx) => {
    if (!(await getSetting(ctx, 'features')).donorHistory) return null;
    const { profile } = ctx.caller;
    const donor = await donorProfileOf(ctx, profile._id);
    if (!donor) return null;
    const answers = (
      await Promise.all(
        DONATION_STATES.map((state) =>
          ctx.db
            .query('responses')
            .withIndex('by_donor_state', (q) => q.eq('donorId', profile._id).eq('state', state))
            .collect(),
        ),
      )
    )
      .flat()
      .filter((response) => isDonation(response.outcomeDonor) && response.isDemo === profile.isDemo);
    const rows = await Promise.all(
      answers.map(async (response) => {
        const request = await ctx.db.get(response.requestId);
        if (!request || request.isDemo !== profile.isDemo) return null;
        const answeredAt = response.outcomeDonorAt ?? response._creationTime;
        return {
          responseId: response._id,
          date: donationDay(response.donatedOn, answeredAt),
          answeredAt,
          place: historyPlace(await requestPlaceNames(ctx, request), request),
          group: donatedGroup(donor.bloodGroup, request.bloodGroup),
          component: request.component,
        };
      }),
    );
    const donations = newestFirst(rows.filter((row) => row !== null)).map(
      ({ responseId, date, place, group, component }) => ({ responseId, date, place, group, component }),
    );
    return {
      donations,
      total: donations.length,
      milestones: donationMilestones(donations.length),
      eligibleFrom: donor.eligibleFrom,
    };
  },
});

/** SCR-D02 "Start receiving requests". */
export const upsert = memberMutation({
  args: {
    bloodGroup: v.union(bloodGroup, v.literal('unknown')),
    gender: v.union(v.literal('male'), v.literal('female'), v.literal('other'), v.literal('unspecified')),
    divisionId: v.id('places'),
    districtId: v.id('places'),
    upazilaId: v.id('places'),
    areaText: v.optional(v.string()),
    institution: v.optional(v.string()),
    travelRange: v.union(v.literal('thana'), v.literal('district')),
    neverDonated: v.boolean(),
    lastDonationDate: v.optional(v.string()),
    lastDonationType: v.optional(component),
    plateletOptIn: v.boolean(),
    callMode,
    checklist: v.object({
      weight: v.boolean(),
      health: v.boolean(),
      screening: v.boolean(),
    }),
    healthConsentVersion: v.string(),
  },
  handler: async (ctx, args) => {
    const { profile, isDemo } = ctx.caller;
    const settings = await getSettings(ctx);
    const now = Date.now();

    valueOf(checkDonorChecklist(args.checklist));
    const lastDonationDate = valueOf(checkLastDonation(args.neverDonated, args.lastDonationDate, dhakaDate(now)));
    const areaText = valueOf(checkShortText(args.areaText, 'areaText'));
    const institution = valueOf(checkShortText(args.institution, 'institution'));
    await checkPlaceChain(ctx, args, { field: 'upazilaId', messageKey: 'validation.VAL-14a.invalid' });
    // The health-data consent is part of the current legal version (X08); an old screen cannot accept an old text.
    if (args.healthConsentVersion !== settings.consentVersion) throw appError('ERR_CONSENT_REQUIRED');

    // A date without a type counts as whole blood — the longer, safer interval (rules/eligibility.ts).
    const lastDonationType = lastDonationDate !== undefined ? (args.lastDonationType ?? 'whole_blood') : undefined;
    const history: DonationHistory = {
      gender: args.gender,
      neverDonated: args.neverDonated,
      ...(lastDonationDate !== undefined ? { lastDonationDate, lastDonationType } : {}),
    };
    const fields = {
      bloodGroup: args.bloodGroup,
      gender: args.gender,
      divisionId: args.divisionId,
      districtId: args.districtId,
      upazilaId: args.upazilaId,
      travelRange: args.travelRange,
      neverDonated: args.neverDonated,
      plateletOptIn: args.plateletOptIn,
      callMode: args.callMode,
      ...computeEligibility(history, settings),
      selfCheckAt: now,
      healthConsentVersion: args.healthConsentVersion,
    };
    const optional = {
      areaText,
      institution,
      lastDonationDate,
      lastDonationType,
    };

    const existing = await donorProfileOf(ctx, profile._id);
    if (existing) {
      // `undefined` removes a field the person cleared.
      await ctx.db.patch(existing._id, { ...fields, ...optional });
    } else {
      await ctx.db.insert('donorProfiles', {
        profileId: profile._id,
        ...fields,
        ...Object.fromEntries(Object.entries(optional).filter(([, value]) => value !== undefined)),
        availability: 'available',
        availabilityConfirmedAt: now,
        volunteersMayCall: false,
        verifiedRequestsOnly: false,
        alertCapPerDay: settings.donorAlertCapPerDay,
        quietStart: settings.quietHours.start,
        quietEnd: settings.quietHours.end,
        urgentOverride: false,
        hidden: false,
        live: false,
        noShowAt: [],
        isDemo,
      });
    }

    const accepted = await ctx.db
      .query('consents')
      .withIndex('by_profile_kind', (q) => q.eq('profileId', profile._id).eq('kind', 'donor_health_contact'))
      .collect();
    if (!accepted.some((row) => row.version === args.healthConsentVersion)) {
      await ctx.db.insert('consents', {
        profileId: profile._id,
        kind: 'donor_health_contact',
        version: args.healthConsentVersion,
        lang: profile.language,
        acceptedAt: now,
      });
    }

    const state = await refreshDonorLive(ctx, profile._id);
    if (!state) throw appError('ERR_INTERNAL');
    return state;
  },
});

/**
 * SCR-D01 status card: Available, Paused until a date (VAL-20: tomorrow to 180 days ahead, a "YYYY-MM-DD" Dhaka date)
 * or Not available — at once, no approval (story D05). A pause ends on the morning of that date (`pauseEndsAt`,
 * Q-034); choosing another date changes it. The same choice again changes nothing.
 */
export const setAvailability = donorMutation({
  args: {
    availability: v.union(v.literal('available'), v.literal('paused'), v.literal('unavailable')),
    pausedUntil: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { donor, caller } = ctx;
    const now = Date.now();
    let pausedUntil: number | undefined;
    if (args.availability === 'paused') {
      const until = valueOf(checkPauseUntil(args.pausedUntil ?? '', dhakaDate(now)));
      pausedUntil = pauseEndsAt(until, await getSettings(ctx));
    }
    if (donor.availability === args.availability && donor.pausedUntil === pausedUntil) return null;
    await ctx.db.patch(donor._id, {
      availability: args.availability,
      pausedUntil,
      availabilityConfirmedAt: now,
      availabilityNudgedAt: undefined,
    });
    await logEvent(ctx, {
      name: 'availability_changed',
      isDemo: donor.isDemo,
      actorRole: caller.role,
      props: { state: args.availability },
    });
    return null;
  },
});

/**
 * SCR-D01 "Yes, still available" (F-505, US-D11, Q-084): the donor confirms their availability as it is — the
 * "Still available to donate?" question and NTF-12 wait another S-28 days. `ERR_NOT_FOUND` while `reminders` is off.
 */
export const confirmStillAvailable = donorMutation({
  args: {},
  handler: async (ctx) => {
    if (!(await getSetting(ctx, 'features')).reminders) throw appError('ERR_NOT_FOUND');
    await ctx.db.patch(ctx.donor._id, { availabilityConfirmedAt: Date.now(), availabilityNudgedAt: undefined });
    return null;
  },
});

/**
 * SCR-D05 "Alert & privacy settings" (F-308, F-404, US-D09, US-D16, Q-087): each choice saves at once; only the fields
 * sent change. Always: platelets, "I'll call them", "Volunteers may call me directly" (V10) and "Hide my donor
 * profile" (`live` is recomputed — a hidden donor gets no requests; answers already given stay). With
 * `features.alertLimits`: the daily cap (S-20's range), the quiet hours ("HH:mm"; the same start and end = none) and
 * the urgent override; "Only verified requests" also needs `features.slips` — otherwise `ERR_NOT_FOUND`. Place and
 * donation details change on SCR-D02 (`upsert`). No audit entry, no event.
 */
export const updateSettings = donorMutation({
  args: {
    plateletOptIn: v.optional(v.boolean()),
    callMode: v.optional(callMode),
    volunteersMayCall: v.optional(v.boolean()),
    hidden: v.optional(v.boolean()),
    verifiedRequestsOnly: v.optional(v.boolean()),
    alertCapPerDay: v.optional(v.number()),
    quietStart: v.optional(v.string()),
    quietEnd: v.optional(v.string()),
    urgentOverride: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const { features } = await getSettings(ctx);
    const limits =
      args.alertCapPerDay !== undefined ||
      args.quietStart !== undefined ||
      args.quietEnd !== undefined ||
      args.urgentOverride !== undefined;
    if ((limits || args.verifiedRequestsOnly !== undefined) && !features.alertLimits) throw appError('ERR_NOT_FOUND');
    if (args.verifiedRequestsOnly !== undefined && !features.slips) throw appError('ERR_NOT_FOUND');
    const cap = args.alertCapPerDay;
    if (cap !== undefined && !(Number.isInteger(cap) && cap >= ALERT_CAP_RANGE.min && cap <= ALERT_CAP_RANGE.max)) {
      throw validationError({
        field: 'alertCapPerDay',
        messageKey: 'validation.VAL-19.invalid',
        params: ALERT_CAP_RANGE,
      });
    }
    for (const field of ['quietStart', 'quietEnd'] as const) {
      const time = args[field];
      if (time !== undefined && !isClockTime(time)) throw appError('ERR_VALIDATION', undefined, field);
    }

    // Only the fields sent: patching a field with `undefined` would remove it.
    const changes = Object.fromEntries(Object.entries(args).filter(([, value]) => value !== undefined)) as typeof args;
    if (Object.keys(changes).length === 0) return null;
    await ctx.db.patch(ctx.donor._id, changes);
    if (args.hidden !== undefined && args.hidden !== ctx.donor.hidden) {
      await refreshDonorLive(ctx, ctx.caller.profile._id);
    }
    return null;
  },
});

/** Pauses ended per run of the hourly job; more go to a follow-up run at once. */
const PAUSES_PER_RUN = 100;

/**
 * Hourly cron (specs §6.6): pauses whose end has come → available again, with NTF-13 "Your pause has ended". Real and
 * practice donors alike, each alert in the donor's own area. The day the pause ends counts as the donor's latest
 * answer for "Still available?" (`availabilityConfirmedAt`, Q-084).
 */
export const endPauses = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const due = await ctx.db
      .query('donorProfiles')
      .withIndex('by_pause', (q) => q.eq('availability', 'paused').lte('pausedUntil', now))
      .take(PAUSES_PER_RUN);
    for (const donor of due) {
      // The donor chose this day themselves: "Still available?" waits S-28 days from here (Q-084).
      await ctx.db.patch(donor._id, {
        availability: 'available',
        pausedUntil: undefined,
        availabilityConfirmedAt: now,
      });
      await logEvent(ctx, {
        name: 'availability_changed',
        isDemo: donor.isDemo,
        actorRole: 'system',
        props: { state: 'available' },
      });
      const profile = await ctx.db.get(donor.profileId);
      if (!profile) continue;
      await sendAlert(ctx, {
        recipientId: profile._id,
        template: 'NTF-13',
        ...pauseEndedText(profile.language),
        url: '/donor',
        androidChannel: 'updates',
        isDemo: donor.isDemo,
      });
    }
    if (due.length === PAUSES_PER_RUN) await ctx.scheduler.runAfter(0, internal.donors.endPauses, {});
    return null;
  },
});
