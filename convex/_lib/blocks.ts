/**
 * Blocks (specs §5 `blocks`, §6 `blocks.create`; story D08: "block that requester from ever notifying or contacting
 * me"). A block works both ways: the two are never matched (`matching.ts`), a blocked donor cannot accept
 * (`ERR_BLOCKED`), and neither sees the other's number (`visibility.ts`, Q-035).
 */
import type { Id } from '../_generated/dataModel';
import type { MutationCtx, QueryCtx } from '../_generated/server';

const pairRow = (ctx: QueryCtx, blockerId: Id<'profiles'>, blockedId: Id<'profiles'>) =>
  ctx.db
    .query('blocks')
    .withIndex('by_pair', (q) => q.eq('blockerId', blockerId).eq('blockedId', blockedId))
    .first();

/** Either of the two blocked the other (by_pair, both ways). */
export async function blockedEitherWay(ctx: QueryCtx, a: Id<'profiles'>, b: Id<'profiles'>): Promise<boolean> {
  return (await pairRow(ctx, a, b)) !== null || (await pairRow(ctx, b, a)) !== null;
}

/** `blocker` blocks `blocked`; doing it twice keeps one row. */
export async function addBlock(ctx: MutationCtx, blockerId: Id<'profiles'>, blockedId: Id<'profiles'>): Promise<void> {
  if ((await pairRow(ctx, blockerId, blockedId)) === null) await ctx.db.insert('blocks', { blockerId, blockedId });
}

/** `blocker` lifts their block on `blocked` (a block the other one made stays). */
export async function removeBlock(
  ctx: MutationCtx,
  blockerId: Id<'profiles'>,
  blockedId: Id<'profiles'>,
): Promise<void> {
  const row = await pairRow(ctx, blockerId, blockedId);
  if (row) await ctx.db.delete(row._id);
}
