/**
 * Hospital slip photos on the server (F-209, US-R13, US-V05, Q-081): what each view shows about a slip, and deleting a
 * stored photo. The rules themselves (VAL-12, who may review, S-26) are in `rules/slips.ts`.
 */
import type { Doc, Id } from '../_generated/dataModel';
import type { MutationCtx } from '../_generated/server';
import { canAttachSlip, slipReviewBlocker } from '../rules/slips';

/** Deletes a stored file if it is still there (a second delete of the same file would throw). */
export async function deleteStoredFile(ctx: MutationCtx, fileId: Id<'_storage'>): Promise<void> {
  if (await ctx.db.system.get(fileId)) await ctx.storage.delete(fileId);
}

/**
 * The slip panel on SCR-M03: its state, the volunteer's reason after "Can't verify", and whether the family may add
 * one (or a new one) now. The photo itself is not part of it.
 */
export function ownerSlip(request: Doc<'requests'>, readOnly: boolean) {
  return {
    status: request.slipStatus,
    reason: request.slipStatus === 'rejected' ? (request.slipReviewReason ?? null) : null,
    canAttach: !readOnly && canAttachSlip(request),
  };
}

/**
 * The slip section on SCR-V03, or null when there is no photo to look at: its state, the reason after "Can't verify",
 * and whether this volunteer may review it now (never on their own request).
 */
export function volunteerSlip(request: Doc<'requests'>, reviewerId: Id<'profiles'>) {
  if (request.slipFileId === undefined || request.slipStatus === 'none') return null;
  const blocker = slipReviewBlocker(
    {
      ...request,
      hasPhoto: true,
      requesterId: request.requesterId,
      createdByVolunteerId: request.createdByVolunteerId ?? null,
    },
    reviewerId,
  );
  return {
    status: request.slipStatus,
    reason: request.slipStatus === 'rejected' ? (request.slipReviewReason ?? null) : null,
    canReview: blocker === null,
  };
}
