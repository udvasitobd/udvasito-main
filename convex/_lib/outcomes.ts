/**
 * "Did the donation happen?" on the server (specs §6.3 `recordOutcome`, §6.6 `confirmationPrompt`; Q-033): who is
 * asked, NTF-10 and its schedule. The rules themselves are in `rules/outcomes.ts`.
 *
 * Each person gets at most one prompt and one reminder per request: the NTF-10s already sent are counted, so a
 * second job (the request was closed, reopened and closed again) asks nobody twice.
 */
import { internal } from '../_generated/api';
import type { Doc, Id } from '../_generated/dataModel';
import type { MutationCtx, QueryCtx } from '../_generated/server';
import { asksAboutDonation, confirmPromptAt, isFinal } from '../rules/outcomes';
import type { Settings } from '../rules/settings';
import { donationPromptText } from './alertText';
import { sendAlert } from './push';

/** Everyone who held a confirmed place on the request (also those marked "not responding"), first confirmed first. */
export async function outcomeTargets(ctx: Pick<QueryCtx, 'db'>, requestId: Id<'requests'>) {
  const rows: Doc<'responses'>[] = [];
  for (const state of ['confirmed', 'not_responding'] as const) {
    rows.push(
      ...(await ctx.db
        .query('responses')
        .withIndex('by_request_state', (q) => q.eq('requestId', requestId).eq('state', state))
        .collect()),
    );
  }
  return rows.sort((a, b) => (a.confirmedAt ?? a.notifiedAt) - (b.confirmedAt ?? b.notifiedAt));
}

/** The family still has an answer to give about at least one donor. */
export function requesterOwesAnswer(targets: readonly Doc<'responses'>[]): boolean {
  return targets.some((r) => !isFinal(r.outcomeRequester));
}

/** How many NTF-10s each person has had for this request. */
async function promptsSent(ctx: MutationCtx, requestId: Id<'requests'>): Promise<Map<Id<'profiles'>, number>> {
  const sent = new Map<Id<'profiles'>, number>();
  const rows = await ctx.db
    .query('notifications')
    .withIndex('by_request', (q) => q.eq('requestId', requestId))
    .collect();
  for (const row of rows) {
    if (row.template === 'NTF-10') sent.set(row.recipientId, (sent.get(row.recipientId) ?? 0) + 1);
  }
  return sent;
}

async function sendPrompt(ctx: MutationCtx, request: Doc<'requests'>, recipientId: Id<'profiles'>): Promise<void> {
  const recipient = await ctx.db.get(recipientId);
  if (!recipient) return;
  await sendAlert(ctx, {
    recipientId,
    template: 'NTF-10',
    requestId: request._id,
    ...donationPromptText(recipient.language),
    url: `/confirm/${request._id}`,
    androidChannel: 'updates',
    isDemo: request.isDemo,
  });
}

/**
 * Sends NTF-10 to everyone who still owes an answer and has had fewer than `round` of them (1 = the prompt, 2 = the
 * reminder). `onlyRequester`: auto-close asks the family at once (§6.6). Returns how many still owe an answer.
 */
export async function promptOutcomes(
  ctx: MutationCtx,
  request: Doc<'requests'>,
  round: 1 | 2,
  onlyRequester = false,
): Promise<number> {
  if (!asksAboutDonation(request.closeReason)) return 0;
  const targets = await outcomeTargets(ctx, request._id);
  if (targets.length === 0) return 0;
  const sent = await promptsSent(ctx, request._id);
  let owing = 0;
  if (!onlyRequester) {
    for (const response of targets) {
      if (isFinal(response.outcomeDonor)) continue;
      owing += 1;
      if ((sent.get(response.donorId) ?? 0) < round) await sendPrompt(ctx, request, response.donorId);
    }
  }
  if (requesterOwesAnswer(targets)) {
    owing += 1;
    if ((sent.get(request.requesterId) ?? 0) < round) await sendPrompt(ctx, request, request.requesterId);
  }
  return owing;
}

/** At every close: the prompt S-19 after the later of the first contact shared and the end (Q-033). */
export async function scheduleOutcomePrompt(
  ctx: MutationCtx,
  request: Doc<'requests'>,
  closedAt: number,
  settings: Settings,
): Promise<void> {
  if (!asksAboutDonation(request.closeReason)) return;
  const targets = await outcomeTargets(ctx, request._id);
  const first = targets[0];
  if (!first) return;
  const at = confirmPromptAt({ neededBy: request.neededBy, closedAt }, first.confirmedAt ?? first.notifiedAt, settings);
  await ctx.scheduler.runAt(at, internal.lifecycle.confirmationPrompt, { requestId: request._id, round: 1 });
}
