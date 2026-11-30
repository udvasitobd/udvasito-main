/**
 * Practice sign-in (D-R4, specs `/api/auth/*`): the checks the Better Auth server hook in `auth.ts` runs for an
 * email + password sign-in. Internal — the hook calls them from the HTTP action; never callable by clients.
 *
 * - A practice address (`p-NN@practice.udvasito.invalid`) signs in only while the practice area is on and only when
 *   its `practiceAccounts` row exists.
 * - 5 wrong PINs per Practice ID within 15 minutes lock that ID for 15 minutes (`rules/practice.ts`, Q-059 point 5),
 *   kept on its `practiceAccounts` row.
 *   Only failures count, so a judge who signs in correctly never uses up a try.
 */
import { v } from 'convex/values';

import { internalMutation, internalQuery } from './_generated/server';
import { practiceAccountById } from './_lib/practice';
import { getSetting } from './_lib/settings';
import { afterWrongPin, pinLocked } from './rules/practice';

export type PracticeSignIn = 'ok' | 'refused' | 'locked';

export const signInCheck = internalQuery({
  args: { practiceId: v.string() },
  handler: async (ctx, { practiceId }): Promise<PracticeSignIn> => {
    if (!(await getSetting(ctx, 'demoAreaEnabled'))) return 'refused';
    const account = await practiceAccountById(ctx, practiceId);
    if (!account) return 'refused';
    return pinLocked(account, Date.now()) ? 'locked' : 'ok';
  },
});

/** A failed practice sign-in uses up one of the ID's tries. */
export const wrongPin = internalMutation({
  args: { practiceId: v.string() },
  handler: async (ctx, { practiceId }) => {
    const account = await practiceAccountById(ctx, practiceId);
    if (account) await ctx.db.patch(account._id, afterWrongPin(account, Date.now()));
    return null;
  },
});
