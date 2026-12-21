/** Who hears admin alerts (NTF-07, NTF-17): active admins and super-admins of the same world (CLAUDE.md rule 6). */
import type { Doc, Id } from '../_generated/dataModel';
import type { MutationCtx, QueryCtx } from '../_generated/server';

export const ADMIN_ROLES: readonly Doc<'profiles'>['role'][] = ['admin', 'superadmin'];
export const isAdminRole = (role: Doc<'profiles'>['role']) => ADMIN_ROLES.includes(role);

/**
 * ERR_LAST_ADMIN: there must always be at least one active admin (admin or super-admin) among real accounts.
 * Counts the active real admins *other than* the target, so changing an admin who is already frozen or suspended is
 * allowed while another active admin remains.
 */
export async function otherActiveAdmins(ctx: QueryCtx, targetId: Id<'profiles'>): Promise<number> {
  let count = 0;
  for (const role of ADMIN_ROLES) {
    const rows = await ctx.db
      .query('profiles')
      .withIndex('by_role', (q) => q.eq('role', role))
      .collect();
    count += rows.filter((p) => p._id !== targetId && !p.isDemo && p.status === 'active').length;
  }
  return count;
}

export async function activeAdmins(ctx: MutationCtx, isDemo: boolean): Promise<Doc<'profiles'>[]> {
  const people: Doc<'profiles'>[] = [];
  for (const role of ['admin', 'superadmin'] as const) {
    const rows = await ctx.db
      .query('profiles')
      .withIndex('by_role', (q) => q.eq('role', role))
      .collect();
    people.push(...rows.filter((p) => p.status === 'active' && p.isDemo === isDemo));
  }
  return people;
}
