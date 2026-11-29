/**
 * `admin.people.*` — specs §6 (SCR-A04 People, SCR-A05 Person; stories A05, A14; Q-043).
 *
 * Admins see people **without phone numbers**; `revealPhone` 📞 is the one way to a number, with a typed reason, a
 * `contactReveals` row, an audit entry and the S-24 volume flag (convex/_lib/visibility.ts). Search is by name or
 * internal ID only — never by phone, so the panel can't be used as a directory. Every change writes an audit entry;
 * practice and real people never meet (the caller's world only). A volunteer who is suspended, banned or leaves the
 * role goes off duty and lets go of every claim (`_lib/claims.ts`); a suspension ends by itself (`endSuspensions`).
 */
import { v } from 'convex/values';

import { internal } from '../_generated/api';
import type { Doc, Id } from '../_generated/dataModel';
import { internalMutation, type QueryCtx } from '../_generated/server';
import { isAdminRole, otherActiveAdmins } from '../_lib/admins';
import { statusNoticeText, volunteerReviewText } from '../_lib/alertText';
import { writeAudit } from '../_lib/audit';
import { adminMutation, adminQuery, type Caller } from '../_lib/auth';
import { releaseClaims, standDown } from '../_lib/claims';
import { donorProfileOf, refreshDonorLive } from '../_lib/donors';
import { appError, validationError } from '../_lib/errors';
import { sendAlert } from '../_lib/push';
import { areaPlaces, volunteerProfileOf } from '../_lib/volunteers';
import { revealPhone as grantAndReveal, type RevealSubjectRole } from '../_lib/visibility';
import { grantableRoles, mayManage, suspensionEndValid } from '../rules/people';
import { dhakaDate } from '../rules/time';
import { ageOn, checkReason } from '../rules/validation';

const SEARCH_LIMIT = 20;

function reasonOf(input: string): string {
  const checked = checkReason(input);
  if (!checked.ok) throw validationError(checked.error);
  return checked.value;
}

/** A person of the caller's world, or ERR_NOT_FOUND (a practice person is never confirmed to a real admin). */
async function personOf(ctx: QueryCtx, caller: Caller, profileId: Id<'profiles'>): Promise<Doc<'profiles'>> {
  const person = await ctx.db.get(profileId);
  if (!person || person.isDemo !== caller.isDemo) throw appError('ERR_NOT_FOUND');
  return person;
}

const asPerson = (profile: Doc<'profiles'>) => ({ id: profile._id as string, role: profile.role });

function requireManage(caller: Caller, target: Doc<'profiles'>): void {
  if (!mayManage(asPerson(caller.profile), asPerson(target))) throw appError('ERR_FORBIDDEN');
}

// ── SCR-A04 · Volunteer applications ────────────────────────────────────────

export const applications = adminQuery({
  args: {},
  handler: async (ctx) => {
    const pending = await ctx.db
      .query('volunteerProfiles')
      .withIndex('by_status', (q) => q.eq('status', 'pending'))
      .collect();
    const mine = pending.filter((row) => row.isDemo === ctx.caller.isDemo);
    const rows = await Promise.all(
      mine.map(async (row) => {
        const person = await ctx.db.get(row.profileId);
        if (!person) return null;
        return {
          volunteerProfileId: row._id,
          profileId: person._id,
          name: person.name,
          phoneVerified: person.phoneVerified,
          areas: await areaPlaces(ctx, row),
          institution: row.institution ?? null,
          motivation: row.motivation,
          appliedAt: row._creationTime,
        };
      }),
    );
    return rows.flatMap((row) => (row ? [row] : [])).sort((a, b) => a.appliedAt - b.appliedAt);
  },
});

export const reviewVolunteer = adminMutation({
  args: {
    volunteerProfileId: v.id('volunteerProfiles'),
    decision: v.union(v.literal('approve'), v.literal('reject')),
    reason: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { profile: admin, isDemo } = ctx.caller;
    const row = await ctx.db.get(args.volunteerProfileId);
    // Already decided (another admin was quicker) or not of this world → nothing to review.
    if (!row || row.isDemo !== isDemo || row.status !== 'pending') throw appError('ERR_NOT_FOUND');
    const person = await ctx.db.get(row.profileId);
    if (!person) throw appError('ERR_NOT_FOUND');
    const reason = args.decision === 'reject' ? reasonOf(args.reason ?? '') : args.reason?.trim() || undefined;

    const now = Date.now();
    await ctx.db.patch(row._id, {
      status: args.decision === 'approve' ? 'approved' : 'rejected',
      reviewedBy: admin._id,
      reviewedAt: now,
      reviewReason: reason,
    });
    // Approval never lowers a role: an admin who applied stays an admin.
    if (args.decision === 'approve' && person.role === 'member') await ctx.db.patch(person._id, { role: 'volunteer' });

    await writeAudit(ctx, {
      actor: { profileId: admin._id, role: admin.role },
      isDemo: admin.isDemo,
      action: 'volunteer_reviewed',
      targetType: 'profile',
      targetId: person._id,
      ...(reason !== undefined ? { reason } : {}),
      meta: { decision: args.decision },
    });
    await sendAlert(ctx, {
      recipientId: person._id,
      template: 'NTF-15',
      ...volunteerReviewText(person.language, args.decision),
      url: args.decision === 'approve' ? '/volunteer' : '/volunteer/apply',
      androidChannel: 'updates',
      isDemo,
    });
    return null;
  },
});

// ── SCR-A04 · Search people ─────────────────────────────────────────────────

export const search = adminQuery({
  args: { text: v.string() },
  handler: async (ctx, args) => {
    const text = args.text.trim();
    if (text === '') return [];
    const { isDemo } = ctx.caller;
    // An internal ID finds exactly that person; anything else is a name search. Never by phone (no directory use).
    const id = ctx.db.normalizeId('profiles', text);
    const found = id
      ? [await ctx.db.get(id)].filter((p): p is Doc<'profiles'> => p !== null && p.isDemo === isDemo)
      : await ctx.db
          .query('profiles')
          .withSearchIndex('search_name', (q) => q.search('name', text).eq('isDemo', isDemo))
          .take(SEARCH_LIMIT);
    return Promise.all(
      found.map(async (person) => {
        const donor = await donorProfileOf(ctx, person._id);
        return {
          profileId: person._id,
          name: person.name,
          role: person.role,
          status: person.status,
          bloodGroup: donor?.bloodGroup ?? null,
          joinedAt: person._creationTime,
        };
      }),
    );
  },
});

// ── SCR-A05 · Person ────────────────────────────────────────────────────────

export const get = adminQuery({
  args: { profileId: v.id('profiles') },
  handler: async (ctx, args) => {
    const { caller } = ctx;
    const person = await personOf(ctx, caller, args.profileId);
    const donor = await donorProfileOf(ctx, person._id);
    const volunteer = await volunteerProfileOf(ctx, person._id);
    const requests = await ctx.db
      .query('requests')
      .withIndex('by_requester_status', (q) => q.eq('requesterId', person._id))
      .collect();
    const responses = await ctx.db
      .query('responses')
      .withIndex('by_donor_state', (q) => q.eq('donorId', person._id))
      .collect();
    const reports = await ctx.db
      .query('reports')
      .withIndex('by_subject', (q) => q.eq('subjectId', person._id))
      .collect();
    const consents = [];
    for (const kind of ['terms_privacy', 'donor_health_contact', 'volunteer_number_display'] as const) {
      const rows = await ctx.db
        .query('consents')
        .withIndex('by_profile_kind', (q) => q.eq('profileId', person._id).eq('kind', kind))
        .collect();
      consents.push(...rows.map((row) => ({ kind, version: row.version, acceptedAt: row.acceptedAt })));
    }
    consents.sort((a, b) => b.acceptedAt - a.acceptedAt);

    const manage = mayManage(asPerson(caller.profile), asPerson(person));
    return {
      profileId: person._id,
      name: person.name,
      // Age only — admins never see the full date of birth (SCR-A05).
      age: ageOn(person.dateOfBirth, dhakaDate(Date.now())),
      role: person.role,
      status: person.status,
      statusReason: person.statusReason ?? null,
      statusUntil: person.statusUntil ?? null,
      language: person.language,
      joinedAt: person._creationTime,
      phoneVerified: person.phoneVerified,
      practiceId: person.practiceId ?? null,
      donor: donor
        ? {
            bloodGroup: donor.bloodGroup,
            availability: donor.availability,
            pausedUntil: donor.pausedUntil ?? null,
            live: donor.live,
          }
        : null,
      volunteer: volunteer
        ? {
            status: volunteer.status,
            areas: await areaPlaces(ctx, volunteer),
            institution: volunteer.institution ?? null,
            onDuty: volunteer.onDuty,
          }
        : null,
      counts: { requests: requests.length, responses: responses.length, reports: reports.length },
      consents,
      /** What this admin may do here (SCR-A05 shows only these). */
      can: {
        roles: grantableRoles(asPerson(caller.profile), asPerson(person)),
        reveal: person.status !== 'deletion_pending',
        status:
          manage &&
          (person.status === 'active' ||
            person.status === 'suspended' ||
            person.status === 'banned' ||
            person.status === 'frozen'),
      },
    };
  },
});

export const setRole = adminMutation({
  args: {
    profileId: v.id('profiles'),
    role: v.union(v.literal('member'), v.literal('volunteer'), v.literal('admin')),
    reason: v.string(),
  },
  handler: async (ctx, args) => {
    const { caller } = ctx;
    const reason = reasonOf(args.reason);
    const person = await personOf(ctx, caller, args.profileId);
    if (!grantableRoles(asPerson(caller.profile), asPerson(person)).includes(args.role))
      throw appError('ERR_FORBIDDEN');
    if (person.role === args.role) return null;
    if (isAdminRole(person.role) && !isAdminRole(args.role) && !person.isDemo) {
      if ((await otherActiveAdmins(ctx, person._id)) === 0) throw appError('ERR_LAST_ADMIN');
    }

    const now = Date.now();
    const volunteer = await volunteerProfileOf(ctx, person._id);
    if (args.role === 'volunteer') {
      // The volunteer role needs an application (areas and the number-display consent); giving it approves it.
      if (!volunteer) throw validationError({ field: 'role', messageKey: 'admin.needsApplication' });
      if (volunteer.status !== 'approved') {
        await ctx.db.patch(volunteer._id, {
          status: 'approved',
          reviewedBy: caller.profile._id,
          reviewedAt: now,
          reviewReason: reason,
        });
      }
    } else if (args.role === 'member' && volunteer?.status === 'approved') {
      // Leaving the volunteer role (or admin) revokes the volunteer standing and ends duty.
      await ctx.db.patch(volunteer._id, {
        status: 'revoked',
        onDuty: false,
        onDutySince: undefined,
        reviewedBy: caller.profile._id,
        reviewedAt: now,
        reviewReason: reason,
      });
      await releaseClaims(ctx, volunteer);
    }
    await ctx.db.patch(person._id, { role: args.role });
    await writeAudit(ctx, {
      actor: { profileId: caller.profile._id, role: caller.role },
      isDemo: caller.isDemo,
      action: 'role_changed',
      targetType: 'profile',
      targetId: person._id,
      reason,
      meta: { from: person.role, to: args.role },
    });
    return null;
  },
});

export const setStatus = adminMutation({
  args: {
    profileId: v.id('profiles'),
    status: v.union(v.literal('active'), v.literal('suspended'), v.literal('banned')),
    reason: v.string(),
    until: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const { caller } = ctx;
    const reason = reasonOf(args.reason);
    const person = await personOf(ctx, caller, args.profileId);
    requireManage(caller, person);
    // Deletion and the age block run their own course; they are not switched here.
    if (person.status === 'deletion_pending' || person.status === 'underage_blocked') throw appError('ERR_FORBIDDEN');
    const now = Date.now();
    if (args.status === 'suspended' && (args.until === undefined || !suspensionEndValid(args.until, now))) {
      throw validationError({ field: 'until', messageKey: 'admin.suspendFor' });
    }
    if (args.status !== 'active' && isAdminRole(person.role) && !person.isDemo) {
      if ((await otherActiveAdmins(ctx, person._id)) === 0) throw appError('ERR_LAST_ADMIN');
    }

    await ctx.db.patch(person._id, {
      status: args.status,
      statusReason: reason,
      statusUntil: args.status === 'suspended' ? args.until : undefined,
    });
    if (args.status !== 'active') await standDown(ctx, await volunteerProfileOf(ctx, person._id));
    await refreshDonorLive(ctx, person._id);

    await writeAudit(ctx, {
      actor: { profileId: caller.profile._id, role: caller.role },
      isDemo: caller.isDemo,
      action: 'status_changed',
      targetType: 'profile',
      targetId: person._id,
      reason,
      meta: { from: person.status, to: args.status },
    });
    await sendAlert(ctx, {
      recipientId: person._id,
      template: 'NTF-14',
      ...statusNoticeText(person.language, args.status, reason),
      url: '/account-status',
      androidChannel: 'updates',
      isDemo: person.isDemo,
    });
    return null;
  },
});

/** 📞 SCR-A05 "Reveal number" (A14): a typed reason, a `contactReveals` row and audit entry each time, S-24 flag. */
export const revealPhone = adminMutation({
  args: { profileId: v.id('profiles'), reason: v.string() },
  handler: async (ctx, args) => {
    const { caller } = ctx;
    const person = await personOf(ctx, caller, args.profileId);
    // Asking to delete the account stops every number of theirs showing at once (Q-049) — admins included (Q-051).
    if (person.status === 'deletion_pending') throw appError('ERR_FORBIDDEN');
    const donor = await donorProfileOf(ctx, person._id);
    const volunteer = await volunteerProfileOf(ctx, person._id);
    const subjectRole: RevealSubjectRole = donor ? 'donor' : volunteer?.status === 'approved' ? 'volunteer' : 'member';
    const phone = await grantAndReveal(ctx, {
      viewer: caller.profile,
      subject: person,
      subjectRole,
      reason: 'admin_reveal',
      reasonText: args.reason,
      expiresAt: Date.now(),
    });
    return { phone };
  },
});

/** Suspended people whose end time has come, per run; the rest follow in a run straight after. */
const SUSPENSIONS_PER_RUN = 100;

/**
 * Hourly cron (specs §6.6 "End suspensions"): a suspension whose `statusUntil` has passed → `active` again, audit
 * `status_changed` by the system. No notification (§6.6 names none; the account simply works again — Q-051). Duty
 * and claims ended with the suspension stay ended: the volunteer goes on duty again when they choose.
 */
export const endSuspensions = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const due = await ctx.db
      .query('profiles')
      .withIndex('by_status_until', (q) => q.eq('status', 'suspended').gt('statusUntil', 0).lte('statusUntil', now))
      .take(SUSPENSIONS_PER_RUN);
    for (const person of due) {
      await ctx.db.patch(person._id, { status: 'active', statusReason: undefined, statusUntil: undefined });
      await refreshDonorLive(ctx, person._id);
      await writeAudit(ctx, {
        actor: 'system',
        isDemo: person.isDemo,
        action: 'status_changed',
        targetType: 'profile',
        targetId: person._id,
        meta: { from: 'suspended', to: 'active', until: person.statusUntil ?? null },
      });
    }
    if (due.length === SUSPENSIONS_PER_RUN) await ctx.scheduler.runAfter(0, internal.admin.people.endSuspensions, {});
    return null;
  },
});
