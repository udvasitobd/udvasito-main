/** Who hears admin alerts (NTF-07, NTF-17): active admins and super-admins of the same world (CLAUDE.md rule 6). */
import type { Doc } from '../_generated/dataModel';
import type { MutationCtx } from '../_generated/server';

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
