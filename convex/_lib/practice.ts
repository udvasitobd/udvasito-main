/**
 * Practice accounts (SCR-A09, D-R4, Q-059): the `practiceAccounts` row behind a practice sign-in. A practice account
 * works only while the practice area is on; switching it off also deletes its sessions (`admin.demo.setEnabled`).
 */
import type { Doc } from '../_generated/dataModel';
import type { QueryCtx } from '../_generated/server';
import { getSetting } from './settings';

export async function practiceAccountByAuthUser(
  ctx: QueryCtx,
  authUserId: string,
): Promise<Doc<'practiceAccounts'> | null> {
  return ctx.db
    .query('practiceAccounts')
    .withIndex('by_authUserId', (q) => q.eq('authUserId', authUserId))
    .unique();
}

export async function practiceAccountById(ctx: QueryCtx, practiceId: string): Promise<Doc<'practiceAccounts'> | null> {
  return ctx.db
    .query('practiceAccounts')
    .withIndex('by_practiceId', (q) => q.eq('practiceId', practiceId))
    .unique();
}

/**
 * True when this sign-in belongs to a practice account and the practice area is off — the auth wrappers then treat it
 * as signed out (Q-059 point 4). A profile carries `practiceId` once onboarded; before that only the row knows.
 */
export async function practiceAccountOff(
  ctx: QueryCtx,
  authUserId: string,
  profile: Doc<'profiles'> | null,
): Promise<boolean> {
  const practice = profile
    ? profile.practiceId !== undefined
    : (await practiceAccountByAuthUser(ctx, authUserId)) !== null;
  return practice && !(await getSetting(ctx, 'demoAreaEnabled'));
}
