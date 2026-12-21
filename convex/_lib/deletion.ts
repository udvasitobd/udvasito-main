/**
 * Deleting an account (SCR-M07, F-603, story D07, PRD §5.9, Q-049).
 *
 * `startDeletion` — the person asked (`profiles.requestDeletion`): status `deletion_pending`; from now on nobody is
 * shown their number through something they would have to answer for. Off duty and their claims released (the
 * escalation runs as after any release); their donor profile stops matching and any confirmed or standby place goes to
 * the next donor; their open requests close as "not needed" and the numbers on them stop showing at once — except a
 * family's post they made as a volunteer and nobody took over yet (Q-080): it is the family's emergency and the
 * number on it is the family's, so it stays open and its donors keep that number (the purge closes it later).
 *
 * `purgeAccount` — S-27 days later (the daily retention job), unless they cancelled: the profile, donor and volunteer
 * profiles, phone checks, their blocks, push tokens and devices, notifications, download files, any invitation for
 * their number and the sign-in itself are deleted; their requests lose every personal field (patient name, ward,
 * note, number, slip photo). Kept, holding ids only: responses (anonymous counts, PRD §5.9; the day of a donation,
 * `donatedOn`, removed — Q-083), contact reveals, consents and the audit log (12 months, PRD §5.9), reports
 * (moderation). Other people's rows that point at the person stay and
 * read a missing profile as "nobody".
 */
import { components } from '../_generated/api';
import type { Doc } from '../_generated/dataModel';
import type { ActionCtx, MutationCtx } from '../_generated/server';
import { withdrawResponse } from '../responses';
import { DONATION_STATES } from '../rules/donationHistory';
import { standDown } from './claims';
import { donorProfileOf, refreshDonorLive } from './donors';
import { pushNotifications } from './push';
import { heldByVolunteer } from './requestFacts';
import { closeRequest } from './requestLifecycle';
import { getSettings } from './settings';
import { deleteStoredFile } from './slips';
import { endTripsOf } from './trips';
import { volunteerProfileOf } from './volunteers';

const OPEN = ['live', 'covered'] as const;

export async function startDeletion(ctx: MutationCtx, profile: Doc<'profiles'>, now: number): Promise<void> {
  await ctx.db.patch(profile._id, { status: 'deletion_pending', deletionRequestedAt: now });
  const settings = await getSettings(ctx);

  await standDown(ctx, await volunteerProfileOf(ctx, profile._id));
  await endTripsOf(ctx, profile._id, 'deleted');

  await refreshDonorLive(ctx, profile._id);
  if (await donorProfileOf(ctx, profile._id)) {
    for (const state of ['confirmed', 'standby'] as const) {
      const held = await ctx.db
        .query('responses')
        .withIndex('by_donor_state', (q) => q.eq('donorId', profile._id).eq('state', state))
        .collect();
      for (const response of held) {
        const request = await ctx.db.get(response.requestId);
        if (request) await withdrawResponse(ctx, response, request, profile.role);
      }
    }
  }

  for (const status of OPEN) {
    const mine = await ctx.db
      .query('requests')
      .withIndex('by_requester_status', (q) => q.eq('requesterId', profile._id).eq('status', status))
      .collect();
    for (const request of mine) {
      if (heldByVolunteer(request)) continue;
      await closeRequest(ctx, { request, reason: 'not_needed', actorRole: profile.role, settings, now });
    }
  }

  // Every number of theirs that is still showing stops now (confirmed places both ways, hotline, case, opt-in).
  const reveals = await ctx.db
    .query('contactReveals')
    .withIndex('by_subject', (q) => q.eq('subjectId', profile._id))
    .collect();
  for (const reveal of reveals) {
    if (reveal.expiresAt <= now) continue;
    // On a family's post they hold, a donor's `confirmed_slot` reveal shows the family's number, not theirs.
    if (reveal.reason === 'confirmed_slot' && reveal.subjectRole === 'requester' && reveal.requestId) {
      const request = await ctx.db.get(reveal.requestId);
      if (request && heldByVolunteer(request) && request.requesterId === profile._id) continue;
    }
    await ctx.db.patch(reveal._id, { expiresAt: now });
  }
}

/** Notifications deleted per run; a person with more is finished by the next run (scheduled straight away). */
export const PURGE_BATCH = 500;

/**
 * Removes the person's data (see above). Returns `more` when a batch limit was hit and nothing else was touched yet,
 * so the caller runs it again; the profile is deleted last, which makes every run safe to repeat.
 */
export async function purgeAccount(ctx: MutationCtx, profile: Doc<'profiles'>, now: number): Promise<'more' | 'done'> {
  const notifications = await ctx.db
    .query('notifications')
    .withIndex('by_recipient', (q) => q.eq('recipientId', profile._id))
    .take(PURGE_BATCH);
  for (const row of notifications) await ctx.db.delete(row._id);
  if (notifications.length === PURGE_BATCH) return 'more';

  const settings = await getSettings(ctx);
  const requests = await ctx.db
    .query('requests')
    .withIndex('by_requester_status', (q) => q.eq('requesterId', profile._id))
    .collect();
  for (const request of requests) {
    if (request.status !== 'closed')
      await closeRequest(ctx, { request, reason: 'not_needed', actorRole: 'system', settings, now });
    if (request.slipFileId) await deleteStoredFile(ctx, request.slipFileId);
    await ctx.db.patch(request._id, {
      patientName: undefined,
      ward: undefined,
      note: undefined,
      contactPhone: '',
      slipFileId: undefined,
      slipStatus: 'none',
      slipReviewedBy: undefined,
      slipReviewReason: undefined,
      personalDataPurgedAt: request.personalDataPurgedAt ?? now,
    });
  }

  // The day of a donation is health data: it goes with the person, the answer stays as a count (Q-083).
  for (const state of DONATION_STATES)
    for (const row of await ctx.db
      .query('responses')
      .withIndex('by_donor_state', (q) => q.eq('donorId', profile._id).eq('state', state))
      .collect())
      if (row.donatedOn !== undefined) await ctx.db.patch(row._id, { donatedOn: undefined });

  await endTripsOf(ctx, profile._id, 'deleted');
  const donor = await donorProfileOf(ctx, profile._id);
  if (donor) await ctx.db.delete(donor._id);
  const volunteer = await volunteerProfileOf(ctx, profile._id);
  if (volunteer) await ctx.db.delete(volunteer._id);
  for (const row of await ctx.db
    .query('phoneVerifications')
    .withIndex('by_profile', (q) => q.eq('profileId', profile._id))
    .collect())
    await ctx.db.delete(row._id);
  for (const row of await ctx.db
    .query('blocks')
    .withIndex('by_blocker', (q) => q.eq('blockerId', profile._id))
    .collect())
    await ctx.db.delete(row._id);
  for (const row of await ctx.db
    .query('webPushSubscriptions')
    .withIndex('by_profile', (q) => q.eq('profileId', profile._id))
    .collect())
    await ctx.db.delete(row._id);
  for (const row of await ctx.db
    .query('exports')
    .withIndex('by_requestedBy', (q) => q.eq('requestedBy', profile._id))
    .collect()) {
    await ctx.storage.delete(row.fileId);
    await ctx.db.delete(row._id);
  }
  if (profile.phone !== '')
    for (const row of await ctx.db
      .query('invitations')
      .withIndex('by_phone', (q) => q.eq('phone', profile.phone))
      .collect())
      await ctx.db.delete(row._id);

  await pushNotifications.removeToken(ctx, { userId: profile._id });
  await pushNotifications.deleteNotificationsForUser(ctx, { userId: profile._id });

  await deleteSignIn(ctx, profile.authUserId);

  await ctx.db.delete(profile._id);
  return 'done';
}

/** Anything that can run the Better Auth component's mutations: a mutation or an action. */
type RunsMutations = { runMutation: ActionCtx['runMutation'] };

/** Deletes a Better Auth user's rows of one model (`session` signs them out everywhere). */
async function deleteAuthRows(ctx: RunsMutations, authUserId: string, model: 'session' | 'account'): Promise<void> {
  let cursor: string | null = null;
  for (;;) {
    const page: { isDone: boolean; continueCursor: string } = await ctx.runMutation(
      components.betterAuth.adapter.deleteMany,
      {
        input: { model, where: [{ field: 'userId', value: authUserId }] },
        paginationOpts: { numItems: 100, cursor },
      },
    );
    if (page.isDone) break;
    cursor = page.continueCursor;
  }
}

/** Signs a Better Auth user out on every device (its sessions; a Convex token already issued expires by itself). */
export async function deleteSessions(ctx: RunsMutations, authUserId: string): Promise<void> {
  await deleteAuthRows(ctx, authUserId, 'session');
}

/** The sign-in itself: sessions, linked Google / password accounts, then the user. */
export async function deleteSignIn(ctx: RunsMutations, authUserId: string): Promise<void> {
  await deleteAuthRows(ctx, authUserId, 'session');
  await deleteAuthRows(ctx, authUserId, 'account');
  await ctx.runMutation(components.betterAuth.adapter.deleteOne, {
    input: { model: 'user', where: [{ field: '_id', value: authUserId }] },
  });
}
