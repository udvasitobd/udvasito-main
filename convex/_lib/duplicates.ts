/**
 * Duplicate requests in the database (F-208, F-707, Q-076): the open requests with a group at a place, and what a merge
 * does. The rules — what counts as the same request, which answer a donor keeps — are in `rules/duplicates.ts`.
 */
import type { Doc, Id } from '../_generated/dataModel';
import type { MutationCtx, QueryCtx } from '../_generated/server';
import { mergedNeeds, planAnswerMerge, type Answer, type OpenFacts } from '../rules/duplicates';
import type { RequestGroup } from '../rules/request';
import type { Settings } from '../rules/settings';
import { requestsMergedText } from './alertText';
import { writeAudit } from './audit';
import type { Caller } from './auth';
import { logEvent } from './events';
import { sendAlert } from './push';
import { closeRequest, scheduleBeforeNeededChecks } from './requestLifecycle';
import { requestPlaceNames } from './requestPlace';
import { moreBagsNeeded, shareContact, tellFamilyConfirmed } from './slots';
import { slotRevealExists } from './visibility';

/** At most this many recent requests of a group at one place are read per status (a normal day has a handful). */
export const DUPLICATE_SCAN = 50;

const OPEN_STATUSES = ['live', 'covered'] as const;

/** The facts `rules/duplicates.ts` compares. */
export function duplicateFacts(request: Doc<'requests'>): OpenFacts {
  return {
    id: request._id,
    isDemo: request.isDemo,
    bloodGroup: request.bloodGroup,
    component: request.component,
    hospitalId: request.hospitalId,
    upazilaId: request.upazilaId,
    status: request.status,
    hiddenByModerator: request.hiddenByModerator,
    createdAt: request._creationTime,
  };
}

/**
 * Open requests in one area with this group and hospital (none: requests without a hospital), posted from `since` up
 * to `until`, newest first — the rules then compare the place and the rest.
 */
export async function openRequestsAlike(
  ctx: QueryCtx,
  key: { isDemo: boolean; bloodGroup: RequestGroup; hospitalId?: Id<'hospitals'> },
  since: number,
  until = Number.MAX_SAFE_INTEGER,
): Promise<Doc<'requests'>[]> {
  const rows: Doc<'requests'>[] = [];
  for (const status of OPEN_STATUSES) {
    const found = await ctx.db
      .query('requests')
      .withIndex('by_dup', (q) =>
        q
          .eq('isDemo', key.isDemo)
          .eq('status', status)
          .eq('bloodGroup', key.bloodGroup)
          .eq('hospitalId', key.hospitalId)
          .gte('_creationTime', since)
          .lte('_creationTime', until),
      )
      .order('desc')
      .take(DUPLICATE_SCAN);
    rows.push(...found);
  }
  return rows;
}

/** A merged request leads to the one it joined; a chain longer than this is not followed (it cannot loop). */
const MERGE_HOPS = 3;

/** The request a merged one now lives on (itself when it was never merged); null when that one is gone. */
export async function followMerges(
  ctx: Pick<QueryCtx, 'db'>,
  request: Doc<'requests'>,
): Promise<Doc<'requests'> | null> {
  let current: Doc<'requests'> | null = request;
  for (let hop = 0; current?.mergedIntoId && hop < MERGE_HOPS; hop += 1)
    current = await ctx.db.get(current.mergedIntoId);
  return current;
}

const answerOf = (response: Doc<'responses'>): Answer => ({
  id: response._id,
  donorProfileId: response.donorProfileId,
  state: response.state,
});

/**
 * Joins `from` to `into` (`requests.merge`, Q-076); the caller has checked who may and that they may be merged. Each
 * donor's answer on `from` moves to `into` unless the donor answered `into` as strongly (`planAnswerMerge`); a moved
 * confirmed donor shares contact details with `into`'s family as after a "yes" — NTF-04 when that is another family —
 * and gets `into`'s "Still coming?" check before needed-by. `into` needs the larger number of bags (dengue if either
 * said so): standby donors move up, and a covered request that is short now searches on. `from` closes as `merged`
 * (no "no longer needed", no outcome prompt). NTF-19 to both families — only the `into` message when one person posted
 * both.
 */
export async function mergeRequests(
  ctx: MutationCtx,
  input: {
    from: Doc<'requests'>;
    into: Doc<'requests'>;
    bloodGroup: Exclude<RequestGroup, 'not_sure'>;
    caller: Caller;
    settings: Settings;
    now: number;
  },
): Promise<void> {
  const { from, into, bloodGroup, caller, settings, now } = input;
  const answersOn = (requestId: Id<'requests'>) =>
    ctx.db
      .query('responses')
      .withIndex('by_request_state', (q) => q.eq('requestId', requestId))
      .collect();
  const [fromAnswers, intoAnswers] = await Promise.all([answersOn(from._id), answersOn(into._id)]);
  const plan = planAnswerMerge(fromAnswers.map(answerOf), intoAnswers.map(answerOf));
  for (const id of plan.remove) await ctx.db.delete(id as Id<'responses'>);

  const sameFamily = from.requesterId === into.requesterId;
  const requester = await ctx.db.get(into.requesterId);
  const movedConfirmed: Doc<'responses'>[] = [];
  for (const id of plan.move) {
    const response = fromAnswers.find((r) => r._id === id);
    if (!response) continue;
    await ctx.db.patch(response._id, { requestId: into._id });
    if (response.state !== 'confirmed') continue;
    const moved = { ...response, requestId: into._id };
    movedConfirmed.push(moved);
    const donor = await ctx.db.get(response.donorId);
    if (!donor || !requester) continue;
    // The same family already had this donor's number on `from`: the day's limit (S-23) does not hold it back again.
    const familyHadNumber =
      sameFamily &&
      (await slotRevealExists(ctx, { viewerId: requester._id, subjectId: donor._id, requestId: from._id }));
    const shared = await shareContact(ctx, {
      request: into,
      donor,
      requester,
      callMode: response.callMode,
      now,
      settings,
      familyHadNumber,
    });
    if (!sameFamily) await tellFamilyConfirmed(ctx, { request: into, requester, donor, shared });
  }
  await scheduleBeforeNeededChecks(ctx, into, movedConfirmed, settings, now);

  const needs = mergedNeeds(from, into);
  await ctx.db.patch(into._id, needs);
  await moreBagsNeeded(ctx, { ...into, ...needs }, into.status === 'covered', settings, now);

  await closeRequest(ctx, { request: from, reason: 'merged', actorRole: caller.role, settings, now });
  await ctx.db.patch(from._id, { mergedIntoId: into._id });

  const names = await requestPlaceNames(ctx, into);
  const families = sameFamily
    ? [{ request: into, side: 'into' as const }]
    : [
        { request: from, side: 'from' as const },
        { request: into, side: 'into' as const },
      ];
  for (const { request, side } of families) {
    const family = await ctx.db.get(request.requesterId);
    if (!family) continue;
    const language = family.language;
    await sendAlert(ctx, {
      recipientId: family._id,
      template: 'NTF-19',
      requestId: request._id,
      ...requestsMergedText(bloodGroup, names.place[language] || names.area[language], side, language),
      url: `/request/${request._id}`,
      androidChannel: 'updates',
      isDemo: request.isDemo,
    });
  }

  await logEvent(ctx, {
    name: 'requests_merged',
    isDemo: into.isDemo,
    requestId: into._id,
    actorRole: caller.role,
    props: { moved: plan.move.length, removed: plan.remove.length, sameFamily },
  });
  await writeAudit(ctx, {
    actor: { profileId: caller.profile._id, role: caller.role },
    isDemo: caller.isDemo,
    action: 'requests_merged',
    targetType: 'request',
    targetId: into._id,
    meta: { fromId: from._id },
  });
}
