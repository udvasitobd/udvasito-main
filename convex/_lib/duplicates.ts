/**
 * Duplicate requests in the database (F-208, F-707, Q-076): the open requests with a group at a place, and what a merge
 * does. The rules — what counts as the same request, which answer a donor keeps — are in `rules/duplicates.ts`.
 */
import type { Doc, Id } from '../_generated/dataModel';
import type { MutationCtx, QueryCtx } from '../_generated/server';
import { mergedNeeds, planAnswerMerge, type Answer, type OpenFacts } from '../rules/duplicates';
import { hasOutcomeToGive } from '../rules/outcomes';
import type { RequestGroup } from '../rules/request';
import type { Settings } from '../rules/settings';
import { requestsMergedText, type Language } from './alertText';
import { writeAudit } from './audit';
import type { Caller } from './auth';
import { blockedEitherWay } from './blocks';
import { logEvent } from './events';
import { sendAlert } from './push';
import { closeRequest, scheduleBeforeNeededChecks, tellNoLongerNeeded, TOLD_ON_CLOSE } from './requestLifecycle';
import { requestPlaceNames } from './requestPlace';
import { moreBagsNeeded, shareContact, tellFamilyConfirmed } from './slots';
import { endTrip } from './trips';
import { slotRevealExists } from './visibility';

/**
 * At most this many recent requests of a group at one place are read per status (a normal day has a handful) — a
 * query bound, not a rule number (Q-076 review).
 */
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
 * Open requests in one area with this group at this hospital — or, without a hospital, at none in this thana — posted
 * from `since` up to `until`, newest first; the rules then compare the rest.
 */
export async function openRequestsAlike(
  ctx: QueryCtx,
  key: { isDemo: boolean; bloodGroup: RequestGroup; hospitalId?: Id<'hospitals'>; upazilaId: Id<'places'> },
  since: number,
  until = Number.MAX_SAFE_INTEGER,
): Promise<Doc<'requests'>[]> {
  const rows: Doc<'requests'>[] = [];
  for (const status of OPEN_STATUSES) {
    const requests = ctx.db.query('requests');
    const query = key.hospitalId
      ? requests.withIndex('by_dup', (q) =>
          q
            .eq('isDemo', key.isDemo)
            .eq('status', status)
            .eq('bloodGroup', key.bloodGroup)
            .eq('hospitalId', key.hospitalId)
            .gte('_creationTime', since)
            .lte('_creationTime', until),
        )
      : requests.withIndex('by_dup_area', (q) =>
          q
            .eq('isDemo', key.isDemo)
            .eq('status', status)
            .eq('bloodGroup', key.bloodGroup)
            .eq('hospitalId', undefined)
            .eq('upazilaId', key.upazilaId)
            .gte('_creationTime', since)
            .lte('_creationTime', until),
        );
    rows.push(...(await query.order('desc').take(DUPLICATE_SCAN)));
  }
  return rows;
}

/** A merged request leads to the one it joined; a chain longer than this is not followed (it cannot loop; a bound). */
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
 * A donor's final answer ("Yes, I donated" …) on an answer the merge removes goes to their answer that stays, when
 * that one has none yet and may hold one — so a donation stays in their history (Q-083).
 */
async function keepDonorOutcomes(
  ctx: MutationCtx,
  answers: readonly Doc<'responses'>[],
  remove: readonly string[],
): Promise<void> {
  const removed = new Set(remove);
  for (const gone of answers) {
    if (!removed.has(gone._id) || gone.outcomeDonor === undefined) continue;
    const kept = answers.find((r) => !removed.has(r._id) && r.donorProfileId === gone.donorProfileId);
    if (!kept || kept.outcomeDonor !== undefined || !hasOutcomeToGive(kept.state)) continue;
    await ctx.db.patch(kept._id, {
      outcomeDonor: gone.outcomeDonor,
      outcomeDonorAt: gone.outcomeDonorAt,
      donatedOn: gone.donatedOn,
    });
  }
}

/**
 * Joins `from` to `into` (`requests.merge`, Q-076); the caller has checked who may and that they may be merged. Each
 * donor's answer on `from` moves to `into` unless the donor answered `into` as strongly (`planAnswerMerge`); a moved
 * confirmed donor shares contact details with `into`'s family as after a "yes" — NTF-04 when that is another family —
 * and gets `into`'s "Still coming?" check before needed-by. A donor who may not help `into` — blocked either way with
 * its family, an account that is not active, or the one who posted it — stays on `from` and hears "No longer needed"
 * (as matching, accepting and standby would never put them there). `into` needs the larger number of bags (dengue if
 * either said so): standby donors move up, and a covered request that is short now searches on. `from` closes as
 * `merged` (no outcome prompt); a moved answer keeps `mergedFromId`, so `from`'s family still sees the donors who said
 * yes to it. NTF-19 to both families — only the `into` message when one person posted both.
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
  const joining: Doc<'responses'>[] = [];
  const staying: Doc<'responses'>[] = [];
  for (const response of fromAnswers) {
    const donor = await ctx.db.get(response.donorId);
    const mayHelp =
      donor?.status === 'active' &&
      donor._id !== into.requesterId &&
      !(await blockedEitherWay(ctx, donor._id, into.requesterId));
    (mayHelp ? joining : staying).push(response);
  }
  const plan = planAnswerMerge(joining.map(answerOf), intoAnswers.map(answerOf));
  await keepDonorOutcomes(ctx, [...joining, ...intoAnswers], plan.remove);
  for (const id of plan.remove) {
    const gone = [...joining, ...intoAnswers].find((r) => r._id === id);
    if (gone) await endTrip(ctx, gone, 'closed');
    await ctx.db.delete(id as Id<'responses'>);
  }

  const sameFamily = from.requesterId === into.requesterId;
  const requester = await ctx.db.get(into.requesterId);
  const movedConfirmed: Doc<'responses'>[] = [];
  for (const id of plan.move) {
    const response = joining.find((r) => r._id === id);
    if (!response) continue;
    // The request the donor first answered stays with the answer through any further merge.
    const mergedFromId = response.mergedFromId ?? from._id;
    await ctx.db.patch(response._id, { requestId: into._id, mergedFromId });
    if (response.state !== 'confirmed') continue;
    const moved = { ...response, requestId: into._id, mergedFromId };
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
  const toldIfStaying: readonly string[] = TOLD_ON_CLOSE.not_needed;
  const fromNames = await requestPlaceNames(ctx, from);
  for (const response of staying) {
    if (!toldIfStaying.includes(response.state)) continue;
    await tellNoLongerNeeded(ctx, {
      request: from,
      bloodGroup,
      names: fromNames,
      donorId: response.donorId,
      reason: 'not_needed',
    });
  }

  // `into`'s family reads its own place; `from`'s family the hospital — or, without one, only the thana: never the
  // place another family typed.
  const names = await requestPlaceNames(ctx, into);
  const placeFor = (side: 'from' | 'into', language: Language) =>
    side === 'into' || into.hospitalId ? names.place[language] || names.area[language] : names.area[language];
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
      ...requestsMergedText(bloodGroup, placeFor(side, language), side, language),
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
    props: { moved: plan.move.length, removed: plan.remove.length, stayed: staying.length, sameFamily },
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
