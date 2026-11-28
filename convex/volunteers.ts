/**
 * Volunteers — specs §6.4 `volunteers.apply`, `getMine`, `setOnDuty`, `setAreas` (SCR-V01, SCR-V02, stories V01, V09,
 * PRD §3.2).
 *
 * Anyone with a verified phone may apply; an admin approves (SCR-A04). Applying again after a rejection, or while still
 * pending, replaces the answers and keeps the application pending; an approved volunteer changes areas on SCR-V02.
 * Consent to show the first name and number while on duty is part of the current legal version, like the donor's
 * health consent (Q-018).
 */
import { v } from 'convex/values';

import type { Id } from './_generated/dataModel';
import type { QueryCtx } from './_generated/server';
import { activeAdmins } from './_lib/admins';
import { applicationReviewText } from './_lib/alertText';
import { memberMutation, memberQuery, volunteerMutation } from './_lib/auth';
import { appError, validationError } from './_lib/errors';
import { logEvent } from './_lib/events';
import { sendAlert } from './_lib/push';
import { getSettings } from './_lib/settings';
import { areaPlaces, checkAreaIds, volunteerProfileOf } from './_lib/volunteers';
import { checkMotivation, checkShortText, type Checked } from './rules/validation';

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
