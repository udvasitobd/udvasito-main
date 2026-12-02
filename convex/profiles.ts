/**
 * Accounts — specs §6.1. `profiles.me` (P0), `profiles.completeOnboarding` (P1, SCR-O03), `updateProfile` (P7,
 * SCR-M06, Q-086) and, for SCR-M07 (P3, Q-049), `whoHasMyNumber`, `exportMyData`, `requestDeletion` / `cancelDeletion`.
 */
import { v } from 'convex/values';

import { internal } from './_generated/api';
import type { Id } from './_generated/dataModel';
import { internalMutation, type MutationCtx, type QueryCtx } from './_generated/server';
import {
  memberAction,
  memberMutation,
  memberMutationWith,
  memberQuery,
  signedInMutation,
  signedInQuery,
} from './_lib/auth';
import { isAdminRole, otherActiveAdmins } from './_lib/admins';
import { writeAudit } from './_lib/audit';
import { startDeletion } from './_lib/deletion';
import { refreshDonorLive } from './_lib/donors';
import { appError, validationError } from './_lib/errors';
import { logEvent } from './_lib/events';
import { myDataFile, numberHolders } from './_lib/myData';
import { practiceAccountByAuthUser } from './_lib/practice';
import { checkSignupLimit, rateLimitedError, rateLimiter } from './_lib/rateLimits';
import { getSetting, getSettings } from './_lib/settings';
import { ownPhone } from './_lib/visibility';
import { deletionDueAt, EXPORT_LINK_MS } from './rules/myData';
import { dhakaDate } from './rules/time';
import {
  checkDateOfBirth,
  checkDeleteWord,
  checkName,
  checkPhone,
  firstNameOf,
  normaliseDriveCode,
  type Checked,
} from './rules/validation';
import { lang } from './schema';

/** The donor group on the caller's practice account row (Q-060), if any. */
async function practiceDonorGroup(ctx: QueryCtx, authUserId: string) {
  return (await practiceAccountByAuthUser(ctx, authUserId))?.donorGroup ?? null;
}

export const me = signedInQuery({
  args: {},
  handler: async (ctx) => {
    const { authUserId, profile } = ctx.signedIn;
    const { consentVersion, deletionDays } = await getSettings(ctx);
    if (!profile) {
      // A practice account onboarding on its phone already sees the practice banner (D-R4).
      const practice = (await practiceAccountByAuthUser(ctx, authUserId)) !== null;
      return {
        profile: null,
        donor: null,
        volunteer: null,
        needsConsent: true,
        flags: { needsOnboarding: true, isDemo: practice, phoneVerified: false, isDonor: false, isVolunteer: false },
      };
    }

    const donor = await ctx.db
      .query('donorProfiles')
      .withIndex('by_profile', (q) => q.eq('profileId', profile._id))
      .unique();
    const volunteer = await ctx.db
      .query('volunteerProfiles')
      .withIndex('by_profile', (q) => q.eq('profileId', profile._id))
      .unique();

    return {
      profile: {
        _id: profile._id,
        name: profile.name,
        firstName: profile.firstName,
        dateOfBirth: profile.dateOfBirth,
        language: profile.language,
        role: profile.role,
        phone: ownPhone(profile),
        phoneVerified: profile.phoneVerified,
        status: profile.status,
        statusUntil: profile.statusUntil ?? null,
        // The person's own account: the admin's reason for a suspension or ban is shown to them (SCR-O06).
        statusReason: profile.statusReason ?? null,
        deletionRequestedAt: profile.deletionRequestedAt ?? null,
        // When personal data is removed (S-27), so SCR-O06 never computes rule numbers on the device.
        deletionDueAt: profile.deletionRequestedAt ? deletionDueAt(profile.deletionRequestedAt, deletionDays) : null,
        practiceId: profile.practiceId ?? null,
        isDemo: profile.isDemo,
        // Q-060: the group a super-admin gave the practice account pre-selects the donor form until there is a donor.
        practiceDonorGroup: !donor && profile.practiceId ? await practiceDonorGroup(ctx, authUserId) : null,
      },
      donor: donor
        ? {
            _id: donor._id,
            bloodGroup: donor.bloodGroup,
            availability: donor.availability,
            pausedUntil: donor.pausedUntil ?? null,
            live: donor.live,
            hidden: donor.hidden,
            plateletOptIn: donor.plateletOptIn,
            eligibleFrom: donor.eligibleFrom,
            eligibleFromPlatelets: donor.eligibleFromPlatelets,
          }
        : null,
      volunteer: volunteer ? { _id: volunteer._id, status: volunteer.status, onDuty: volunteer.onDuty } : null,
      needsConsent: profile.consentVersion !== consentVersion,
      flags: {
        needsOnboarding: false,
        isDemo: profile.isDemo,
        phoneVerified: profile.phoneVerified,
        isDonor: donor !== null,
        isVolunteer: volunteer?.status === 'approved',
      },
    };
  },
});

/** Campaign codes are short ids from a QR/link (`?c=`); anything else is ignored, never an error (V07). */
const CAMPAIGN_CODE = /^[A-Za-z0-9_-]{1,32}$/;

/**
 * SCR-O03 → `{result: "ok" | "underage"}`. Re-runs VAL-01/02/03 on the server, stores the consent the person gave on
 * the welcome screen (`consents` row + audit `consent_accepted`), and blocks under-18s (G-13).
 *
 * - Already onboarded → the stored result, nothing changes (a double tap or a retry after a lost reply is harmless).
 * - Under 18 → `status: "underage_blocked"`. Only the date of birth is kept, as the reason for the block; the name and
 *   number of a child are not stored and no consent is recorded (a minor cannot give it) — Q-013.
 * - A campus drive's code (`?c=`, any case) is kept — and the drive's `signups` counted — only for a real account
 *   while the drive is open (Q-078): never for a practice account or an under-18.
 * - S-25: a network creates at most `signupsPerDevicePerHour` profiles an hour → `ERR_RATE_LIMITED {minutes}`.
 * - Practice account (D-R4, Q-059): the server sets `isDemo` and `practiceId` from its `practiceAccounts` row, never
 *   from the client. S-25 does not apply: a super-admin made the account, and judges share the venue's network
 *   (Q-069). Its events and audit rows are practice rows.
 */
export const completeOnboarding = signedInMutation({
  args: {
    name: v.string(),
    dateOfBirth: v.string(),
    phone: v.string(),
    language: lang,
    consentVersion: v.string(),
    consentAcceptedAt: v.number(),
    campaignCode: v.optional(v.string()),
  },
  handler: async (ctx, args): Promise<{ result: 'ok' | 'underage' }> => {
    const { authUserId, profile: existing } = ctx.signedIn;
    if (existing) return { result: existing.status === 'underage_blocked' ? 'underage' : 'ok' };

    const settings = await getSettings(ctx);
    const now = Date.now();
    const practice = await practiceAccountByAuthUser(ctx, authUserId);
    const isDemo = practice !== null;
    const area = practice ? { isDemo: true, practiceId: practice.practiceId } : { isDemo: false };
    const signupLimit = () => (isDemo ? Promise.resolve() : checkSignupLimit(ctx, settings.signupsPerDevicePerHour));

    const dob = checkDateOfBirth(args.dateOfBirth, dhakaDate(now), settings.minAge);
    if (!dob.ok) throw validationError(dob.error);

    if (dob.value.underage) {
      await signupLimit();
      await ctx.db.insert('profiles', {
        authUserId,
        name: '',
        firstName: '',
        dateOfBirth: dob.value.dateOfBirth,
        language: args.language,
        role: 'member',
        phone: '',
        phoneVerified: false,
        status: 'underage_blocked',
        consentVersion: '',
        lastActiveAt: now,
        ...area,
      });
      await logEvent(ctx, { name: 'profile_completed', isDemo, props: { underage: true } });
      return { result: 'underage' };
    }

    const name = checkName(args.name);
    if (!name.ok) throw validationError(name.error);
    const phone = checkPhone(args.phone);
    if (!phone.ok) throw validationError(phone.error);
    // The welcome screen showed an older notice than the one in force → read and accept again.
    if (args.consentVersion !== settings.consentVersion) throw appError('ERR_CONSENT_REQUIRED');

    const code = args.campaignCode?.trim();
    const campaign =
      !isDemo && code && CAMPAIGN_CODE.test(code)
        ? await ctx.db
            .query('campaigns')
            .withIndex('by_code', (q) => q.eq('code', normaliseDriveCode(code)))
            .unique()
        : null;
    const counted = campaign?.active ? campaign : null;
    const campaignCode = counted?.code;

    // S-25 last: a form error never uses up one of the network's sign-ups.
    await signupLimit();

    const profileId = await ctx.db.insert('profiles', {
      authUserId,
      name: name.value,
      firstName: firstNameOf(name.value),
      dateOfBirth: dob.value.dateOfBirth,
      language: args.language,
      role: 'member',
      phone: phone.value,
      phoneVerified: false,
      status: 'active',
      consentVersion: settings.consentVersion,
      lastActiveAt: now,
      ...(campaignCode !== undefined ? { campaignCode } : {}),
      ...area,
    });
    // Counted just after, apart from this sign-up (many students at one stall add to the same drive row).
    if (counted) await ctx.scheduler.runAfter(0, internal.campaigns.countSignup, { campaignId: counted._id });
    // The device records when the box was ticked; a clock ahead of the server never stores a future time.
    const acceptedAt = Math.min(args.consentAcceptedAt, now);
    await ctx.db.insert('consents', {
      profileId,
      kind: 'terms_privacy',
      version: settings.consentVersion,
      lang: args.language,
      acceptedAt,
    });
    await writeAudit(ctx, {
      actor: { profileId, role: 'member' },
      isDemo, // as the profile above
      action: 'consent_accepted',
      targetType: 'profile',
      targetId: profileId,
      meta: { kind: 'terms_privacy', version: settings.consentVersion },
    });
    await logEvent(ctx, {
      name: 'profile_completed',
      isDemo,
      actorRole: 'member',
      props: { underage: false, campaign: campaignCode !== undefined },
    });
    return { result: 'ok' };
  },
});

/**
 * The language chosen in the app (specs §1.6 rule 2) — kept on the profile so notifications and helpline texts use it.
 * A preference, not an action: allowed in every account state except the under-18 block, and with an older consent.
 */
export const updateLanguage = memberMutationWith({
  statuses: ['active', 'frozen', 'suspended', 'banned', 'deletion_pending'],
  allowStaleConsent: true,
})({
  args: { language: lang },
  handler: async (ctx, { language }) => {
    const { profile } = ctx.caller;
    if (profile.language !== language) await ctx.db.patch(profile._id, { language });
    return null;
  },
});

/**
 * SCR-M06 "Edit profile" (F-105, US-D13, Q-086; switch `editProfile`): the name and the mobile number, checked as at
 * onboarding (VAL-01, VAL-03). The date of birth never changes here. A new number is not verified until the person
 * verifies it (SCR-O04): the donor gets no requests until then, an on-duty volunteer goes off duty (going on duty
 * needs a verified number) and every verification still in progress stops — an in-person code a volunteer already
 * looked up showed the old number's last digits. "One verified account per number" is checked when the new number is
 * verified, never here, so the form tells nobody whether a number is registered. The same number written another way
 * changes nothing.
 */
export const updateProfile = memberMutation({
  args: { name: v.optional(v.string()), phone: v.optional(v.string()) },
  handler: async (ctx, args) => {
    if (!(await getSetting(ctx, 'features')).editProfile) throw appError('ERR_NOT_FOUND');
    const { profile, role, isDemo } = ctx.caller;
    const name = args.name === undefined ? undefined : checked(checkName(args.name));
    const phone = args.phone === undefined ? undefined : checked(checkPhone(args.phone));

    if (name !== undefined && name !== profile.name) {
      await ctx.db.patch(profile._id, { name, firstName: firstNameOf(name) });
    }
    if (phone === undefined || phone === profile.phone) return null;

    await ctx.db.patch(profile._id, {
      phone,
      phoneVerified: false,
      phoneVerifiedAt: undefined,
      phoneVerifiedVia: undefined,
      phoneVerifiedBy: undefined,
    });
    await stopVerifications(ctx, profile._id);
    await refreshDonorLive(ctx, profile._id);
    const volunteer = await ctx.db
      .query('volunteerProfiles')
      .withIndex('by_profile', (q) => q.eq('profileId', profile._id))
      .unique();
    if (volunteer?.onDuty) {
      // Cases the volunteer already took stay with them, as when they go off duty themselves (`volunteers.setOnDuty`).
      await ctx.db.patch(volunteer._id, { onDuty: false, onDutySince: undefined });
      await logEvent(ctx, { name: 'volunteer_duty_changed', isDemo, actorRole: role, props: { onDuty: false } });
    }
    return null;
  },
});

/** The checked value, or the field error as `ERR_VALIDATION` (the form shows it under its field). */
function checked<T>(result: Checked<T>): T {
  if (!result.ok) throw validationError(result.error);
  return result.value;
}

/** Pending codes and links, and "Use this number?" answers, were about the old number: none may verify the new one. */
async function stopVerifications(ctx: MutationCtx, profileId: Id<'profiles'>): Promise<void> {
  const rows = await ctx.db
    .query('phoneVerifications')
    .withIndex('by_profile', (q) => q.eq('profileId', profileId))
    .collect();
  for (const row of rows) {
    const open = row.status === 'pending' || (row.status === 'mismatch' && row.verifiedPhone !== undefined);
    if (open) await ctx.db.patch(row._id, { status: 'expired' });
  }
}

// ── SCR-M07 · Privacy & my data (F-603, story D07, PRD §5.9, Q-049) ──────────

/** "Who has my number": every reveal of the caller's number, newest first — first name, role, request, until when. */
export const whoHasMyNumber = memberQuery({
  args: {},
  handler: async (ctx) => numberHolders(ctx, ctx.caller.profile),
});

/**
 * "Download my data": a JSON file of the caller's own data in storage, an `exports` row, a link that works 24 hours
 * (the file and row are deleted then). 2 a day per person.
 */
export const exportMyData = memberAction({
  args: {},
  handler: async (ctx): Promise<{ url: string; expiresAt: number }> => {
    const profileId = ctx.caller.profile._id;
    const json: string = await ctx.runMutation(internal.profiles.exportBuild, { profileId });
    const fileId = await ctx.storage.store(new Blob([json], { type: 'application/json' }));
    return await ctx.runMutation(internal.profiles.exportSaved, { profileId, fileId });
  },
});

/** Step 1 of `exportMyData`: the daily limit, then the file's contents. Internal — only that action calls it. */
export const exportBuild = internalMutation({
  args: { profileId: v.id('profiles') },
  handler: async (ctx, { profileId }): Promise<string> => {
    const profile = await ctx.db.get(profileId);
    if (!profile) throw appError('ERR_NOT_FOUND');
    const limit = await rateLimiter.limit(ctx, 'myDataExportPerDay', { key: profileId });
    if (!limit.ok) throw rateLimitedError(limit.retryAfter);
    return JSON.stringify(await myDataFile(ctx, profile, Date.now()), null, 2);
  },
});

/** Step 2 of `exportMyData`: the `exports` row, its deletion at expiry, the audit entry and the link. */
export const exportSaved = internalMutation({
  args: { profileId: v.id('profiles'), fileId: v.id('_storage') },
  handler: async (ctx, { profileId, fileId }): Promise<{ url: string; expiresAt: number }> => {
    const profile = await ctx.db.get(profileId);
    const url = await ctx.storage.getUrl(fileId);
    if (!profile || !url) throw appError('ERR_NOT_FOUND');
    const expiresAt = Date.now() + EXPORT_LINK_MS;
    const exportId = await ctx.db.insert('exports', { kind: 'my_data', requestedBy: profileId, fileId, expiresAt });
    await ctx.scheduler.runAt(expiresAt, internal.profiles.exportExpire, { exportId });
    await writeAudit(ctx, {
      actor: { profileId, role: profile.role },
      isDemo: profile.isDemo,
      action: 'export_created',
      targetType: 'profile',
      targetId: profileId,
      meta: { kind: 'my_data' },
    });
    return { url, expiresAt };
  },
});

/** The download link stops working: the file and its row go (also when the account was deleted meanwhile). */
export const exportExpire = internalMutation({
  args: { exportId: v.id('exports') },
  handler: async (ctx, { exportId }) => {
    const row = await ctx.db.get(exportId);
    if (!row) return null;
    await ctx.storage.delete(row.fileId);
    await ctx.db.delete(exportId);
    return null;
  },
});

/**
 * "Delete my account" (VAL-25: exactly `DELETE` or `মুছুন`). The account is `deletion_pending` at once — numbers stop
 * showing, duty and claims end, places pass to the next donor, open requests close — and its personal data is removed
 * S-27 days later unless the person cancels (`retention.purge`).
 */
export const requestDeletion = memberMutation({
  args: { confirmWord: v.string() },
  handler: async (ctx, { confirmWord }) => {
    const checked = checkDeleteWord(confirmWord);
    if (!checked.ok) throw validationError(checked.error);
    const { profile } = ctx.caller;
    // There must always be at least one admin (as for a role or status change).
    if (isAdminRole(profile.role) && !profile.isDemo && (await otherActiveAdmins(ctx, profile._id)) === 0)
      throw appError('ERR_LAST_ADMIN');
    const now = Date.now();
    await startDeletion(ctx, profile, now);
    const { deletionDays } = await getSettings(ctx);
    const deleteBy = deletionDueAt(now, deletionDays);
    await ctx.scheduler.runAt(deleteBy, internal.retention.purge, { profileId: profile._id, requestedAt: now });
    await writeAudit(ctx, {
      actor: { profileId: profile._id, role: profile.role },
      isDemo: profile.isDemo,
      action: 'deletion_requested',
      targetType: 'profile',
      targetId: profile._id,
      meta: { deletionDays },
    });
    return { deleteBy };
  },
});

/**
 * "Cancel deletion" (SCR-O06): back to `active` before the purge ran; the planned purge then does nothing. Requests
 * closed when deletion began stay closed; duty and donor alerts start again as the person chooses.
 */
export const cancelDeletion = memberMutationWith({ statuses: ['deletion_pending'], allowStaleConsent: true })({
  args: {},
  handler: async (ctx) => {
    const { profile } = ctx.caller;
    await ctx.db.patch(profile._id, { status: 'active', deletionRequestedAt: undefined });
    await refreshDonorLive(ctx, profile._id);
    await writeAudit(ctx, {
      actor: { profileId: profile._id, role: profile.role },
      isDemo: profile.isDemo,
      action: 'status_changed',
      targetType: 'profile',
      targetId: profile._id,
      meta: { from: 'deletion_pending', to: 'active' },
    });
    return null;
  },
});
