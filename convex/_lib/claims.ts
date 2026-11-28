/**
 * A volunteer's claims on requests ("I'm on it", F-704) when the volunteer can no longer act: account deletion,
 * suspension, ban, freeze or leaving the volunteer role. While a request is claimed, the escalation (NTF-07) waits and
 * nobody else can claim it — so a claim must never outlive the volunteer's standing.
 */
import type { Doc, Id } from '../_generated/dataModel';
import type { MutationCtx, QueryCtx } from '../_generated/server';
import { escalateAfterRelease } from '../matching';
import { hasRole } from './auth';
import { countClaim } from './volunteers';

const OPEN = ['live', 'covered'] as const;

/** Releases every open request this volunteer has claimed; each escalates as after any release. */
export async function releaseClaims(ctx: MutationCtx, volunteer: Doc<'volunteerProfiles'>): Promise<void> {
  for (const status of OPEN) {
    const claimed = await ctx.db
      .query('requests')
      .withIndex('by_claimed', (q) => q.eq('claimedByVolunteerId', volunteer._id).eq('status', status))
      .collect();
    for (const request of claimed) {
      await ctx.db.patch(request._id, { claimedByVolunteerId: undefined });
      await countClaim(ctx, volunteer._id, -1);
      await escalateAfterRelease(ctx, { ...request, claimedByVolunteerId: undefined });
    }
  }
}

/** Off duty and every open claim released — the volunteer can't act on a request any more. */
export async function standDown(ctx: MutationCtx, volunteer: Doc<'volunteerProfiles'> | null): Promise<void> {
  if (!volunteer) return;
  if (volunteer.onDuty) await ctx.db.patch(volunteer._id, { onDuty: false, onDutySince: undefined });
  await releaseClaims(ctx, volunteer);
}

/** Whether a claim may stay with this volunteer: approved, an active account and still in a volunteer role. */
export async function claimHolds(
  ctx: QueryCtx,
  volunteerProfileId: Id<'volunteerProfiles'> | undefined,
): Promise<boolean> {
  if (volunteerProfileId === undefined) return false;
  const volunteer = await ctx.db.get(volunteerProfileId);
  if (volunteer?.status !== 'approved') return false;
  const profile = await ctx.db.get(volunteer.profileId);
  return profile !== null && profile.status === 'active' && hasRole(profile.role, 'volunteer');
}
