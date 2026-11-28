/**
 * Volunteers — specs §6.4 `volunteers.apply`, `volunteers.getMine` (SCR-V01, story V01, PRD §3.2).
 *
 * Anyone with a verified phone may apply; an admin approves (SCR-A04). Applying again after a rejection, or while still
 * pending, replaces the answers and keeps the application pending; an approved volunteer changes areas on SCR-V02.
 * Consent to show the first name and number while on duty is part of the current legal version, like the donor's
 * health consent (Q-018).
 */
import { v } from 'convex/values';

import type { Id } from './_generated/dataModel';
import { activeAdmins } from './_lib/admins';
import { applicationReviewText } from './_lib/alertText';
import { memberMutation, memberQuery } from './_lib/auth';
import { appError, validationError } from './_lib/errors';
import { logEvent } from './_lib/events';
import { sendAlert } from './_lib/push';
import { getSettings } from './_lib/settings';
import { areaPlaces, volunteerProfileOf } from './_lib/volunteers';
import { checkMotivation, checkShortText, checkVolunteerAreas, type Checked } from './rules/validation';

function valueOf<T>(checked: Checked<T>): T {
  if (!checked.ok) throw validationError(checked.error);
  return checked.value;
}

const AREAS_ERROR = { field: 'areas', messageKey: 'validation.VAL-16.areas' } as const;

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
    const areas = valueOf(checkVolunteerAreas(args.upazilaIds, args.districtIds));
    const motivation = valueOf(checkMotivation(args.motivation));
    const institution = valueOf(checkShortText(args.institution, 'institution'));
    const settings = await getSettings(ctx);
    if (args.consentVersion !== settings.consentVersion) throw appError('ERR_CONSENT_REQUIRED');

    // Every id must be a district (the whole-district shortcut) or a thana/upazila; a thana inside a chosen whole
    // district adds nothing, so it is dropped.
    const districts = await Promise.all(areas.districtIds.map((id) => ctx.db.get(id)));
    if (districts.some((place) => place?.level !== 'district')) throw validationError(AREAS_ERROR);
    const upazilas = await Promise.all(areas.upazilaIds.map((id) => ctx.db.get(id)));
    const wholeDistricts = new Set<Id<'places'>>(areas.districtIds);
    const upazilaIds: Id<'places'>[] = [];
    for (const place of upazilas) {
      if (place?.level !== 'upazila') throw validationError(AREAS_ERROR);
      if (place.parentId === undefined || !wholeDistricts.has(place.parentId)) upazilaIds.push(place._id);
    }

    const existing = await volunteerProfileOf(ctx, profile._id);
    // An approved volunteer changes areas on SCR-V02; an old copy of this screen changes nothing.
    if (existing?.status === 'approved') return null;

    const now = Date.now();
    const answers = {
      upazilaIds,
      districtIds: areas.districtIds,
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
        districtIds: areas.districtIds,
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
        props: { upazilas: upazilaIds.length, districts: areas.districtIds.length, again: existing !== null },
      });
    }
    return null;
  },
});
