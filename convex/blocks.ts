/**
 * `blocks.create` / `blocks.remove` (specs §6; story D08). What a block does: `_lib/blocks.ts`. Blocking also happens
 * from the report sheet ("Block this person", `reports.create`).
 */
import { v } from 'convex/values';

import { memberMutation } from './_lib/auth';
import { addBlock, removeBlock } from './_lib/blocks';
import { releasePlacesBetween } from './_lib/slots';
import { appError } from './_lib/errors';

export const create = memberMutation({
  args: { profileId: v.id('profiles') },
  handler: async (ctx, { profileId }) => {
    const me = ctx.caller.profile;
    const other = await ctx.db.get(profileId);
    if (!other || other._id === me._id || other.isDemo !== me.isDemo) throw appError('ERR_NOT_FOUND');
    await addBlock(ctx, me._id, other._id);
    await releasePlacesBetween(ctx, me._id, other._id, me.role);
    return null;
  },
});

export const remove = memberMutation({
  args: { profileId: v.id('profiles') },
  handler: async (ctx, { profileId }) => {
    await removeBlock(ctx, ctx.caller.profile._id, profileId);
    return null;
  },
});
