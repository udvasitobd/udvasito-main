/**
 * Automatic flags (F-803, story A02, G-09, G-10, Q-050) → `moderationItems`, for the moderation queue (P5). Each runs
 * in this job after the request is saved, so a flag never blocks, delays or fails a request.
 *
 * - `money_mention` (medium): the request's typed text — patient name, ward, place, note — holds a `moneyWords` entry.
 *   Checked at posting and when the note changes; one open flag per request.
 * - `request_farming` (medium): a member's requests of the last `requestFarmingFlag.days` days show the G-09 pattern
 *   (`farmingSignals`). Checked when a member posts; one open flag per person — after a decision, a pattern that
 *   is still there flags again at the next request.
 * - `reveal_volume` (S-24) is raised in `_lib/visibility.ts`.
 *
 * Flags send no notification (reports do — NTF-17); they wait in the queue.
 */
import { v } from 'convex/values';

import type { Doc, Id } from './_generated/dataModel';
import { internalMutation, type MutationCtx } from './_generated/server';
import { getSettings } from './_lib/settings';
import { farmingPlaceKey, farmingSignals, farmingWindowStart, moneyWordsIn } from './rules/flags';
import type { Settings } from './rules/settings';

const STATUSES = ['live', 'covered', 'closed'] as const;

type FlagKind = 'money_mention' | 'request_farming';

async function openFlags(ctx: MutationCtx, subjectId: Id<'profiles'>, kind: FlagKind) {
  return ctx.db
    .query('moderationItems')
    .withIndex('by_subject_kind', (q) => q.eq('subjectId', subjectId).eq('kind', kind).eq('status', 'open'))
    .collect();
}

async function raise(ctx: MutationCtx, kind: FlagKind, request: Doc<'requests'>): Promise<void> {
  await ctx.db.insert('moderationItems', {
    type: 'flag',
    kind,
    subjectId: request.requesterId,
    requestId: request._id,
    severity: 'medium',
    status: 'open',
    isDemo: request.isDemo,
  });
}

/** G-09: the person's requests and the donors whose numbers they received, over the window. */
async function farmingFound(ctx: MutationCtx, request: Doc<'requests'>, settings: Settings): Promise<boolean> {
  const since = farmingWindowStart(Date.now(), settings);
  const requests = (
    await Promise.all(
      STATUSES.map((status) =>
        ctx.db
          .query('requests')
          .withIndex('by_requester_status', (q) =>
            q.eq('requesterId', request.requesterId).eq('status', status).gte('_creationTime', since),
          )
          .collect(),
      ),
    )
  ).flat();
  const reveals = await ctx.db
    .query('contactReveals')
    .withIndex('by_viewer', (q) => q.eq('viewerId', request.requesterId).gte('_creationTime', since))
    .collect();
  const donors = new Set(
    reveals.filter((r) => r.reason === 'confirmed_slot' && r.subjectRole === 'donor').map((r) => r.subjectId),
  );
  const asks = requests.map((r) => ({
    bloodGroup: r.bloodGroup,
    placeKey: farmingPlaceKey(r),
    ...(r.closeReason ? { closeReason: r.closeReason } : {}),
  }));
  return farmingSignals(asks, donors.size, settings).length > 0;
}

export const checkRequest = internalMutation({
  args: { requestId: v.id('requests'), farming: v.boolean() },
  handler: async (ctx, { requestId, farming }) => {
    const request = await ctx.db.get(requestId);
    if (!request) return null;
    const settings = await getSettings(ctx);

    const typed = [request.patientName, request.ward, request.placeText, request.note];
    if (moneyWordsIn(typed, settings.moneyWords).length > 0) {
      const open = await openFlags(ctx, request.requesterId, 'money_mention');
      if (!open.some((flag) => flag.requestId === requestId)) await raise(ctx, 'money_mention', request);
    }

    if (farming && (await openFlags(ctx, request.requesterId, 'request_farming')).length === 0) {
      if (await farmingFound(ctx, request, settings)) await raise(ctx, 'request_farming', request);
    }
    return null;
  },
});
