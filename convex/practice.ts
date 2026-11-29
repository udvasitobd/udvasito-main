/**
 * Practice sign-in (D-R4, specs `/api/auth/*`): the checks the Better Auth server hook in `auth.ts` runs for an
 * email + password sign-in. Internal — the hook calls them from the HTTP action; never callable by clients.
 *
 * - A practice address (`p-NN@practice.udvasito.invalid`) signs in only while the practice area is on and only when
 *   its `practiceAccounts` row exists.
 * - 5 wrong PINs per Practice ID within 15 minutes lock that ID (`practicePin`, `_lib/rateLimits.ts`, Q-059 point 5).
 *   Only failures count, so a judge who signs in correctly never uses up a try.
 */
import { v } from 'convex/values';

import { internalMutation, internalQuery } from './_generated/server';
import { practiceAccountById } from './_lib/practice';
import { rateLimiter } from './_lib/rateLimits';
import { getSetting } from './_lib/settings';

export type PracticeSignIn = 'ok' | 'refused' | 'locked';

export const signInCheck = internalQuery({
  args: { practiceId: v.string() },
  handler: async (ctx, { practiceId }): Promise<PracticeSignIn> => {
    if (!(await getSetting(ctx, 'demoAreaEnabled'))) return 'refused';
    if (!(await practiceAccountById(ctx, practiceId))) return 'refused';
    const lock = await rateLimiter.check(ctx, 'practicePin', { key: practiceId });
    return lock.ok ? 'ok' : 'locked';
  },
});

/** A failed practice sign-in uses up one of the ID's tries. */
export const wrongPin = internalMutation({
  args: { practiceId: v.string() },
  handler: async (ctx, { practiceId }) => {
    await rateLimiter.limit(ctx, 'practicePin', { key: practiceId });
    return null;
  },
});
