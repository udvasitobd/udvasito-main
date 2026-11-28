/**
 * Request lifecycle jobs — specs §6.6, PRD §5.5. "Still coming?": S-15 after a donor's confirmation and S-15c before
 * needed-by (`_lib/slots.ts` schedules both), a confirmed donor gets NTF-08. With no answer within S-16 the first
 * standby donor moves up in addition — the silent donor stays confirmed — or the next wave runs now (Q-031).
 * `autoClose` closes a request still open S-17 after needed-by (`expired`, Q-032) and asks the family "Did the
 * donation happen?" at once; `confirmationPrompt` asks everyone who still owes that answer (S-19, one reminder S-19b,
 * Q-033). Every job re-checks state first, so a late or repeated run changes nothing.
 */
import { v } from 'convex/values';

import { internal } from './_generated/api';
import { internalMutation } from './_generated/server';
import { stillComingText } from './_lib/alertText';
import { logEvent } from './_lib/events';
import { sendAlert } from './_lib/push';
import { promptOutcomes } from './_lib/outcomes';
import { closeRequest } from './_lib/requestLifecycle';
import { requestPlaceNames } from './_lib/requestPlace';
import { getSettings } from './_lib/settings';
import { replaceDonor } from './_lib/slots';
import { autoCloseAt } from './rules/lifecycle';
import { confirmReminderAt } from './rules/outcomes';
import { stillComingOpen } from './rules/responses';

const MINUTE_MS = 60 * 1000;

/**
 * `at` = the check's planned time: a check that already asked (a retry) does nothing, and neither does one inside the
 * answer window (S-16) of the question before. `neededBy` = the needed-by the check before it belongs to: once
 * needed-by has moved, that check does nothing (`_lib/requestLifecycle.ts` plans the new one).
 */
export const stillComingCheck = internalMutation({
  args: { responseId: v.id('responses'), at: v.number(), neededBy: v.optional(v.number()) },
  handler: async (ctx, { responseId, at, neededBy }) => {
    const response = await ctx.db.get(responseId);
    if (!response || response.state !== 'confirmed') return null;
    const [request, donor] = await Promise.all([ctx.db.get(response.requestId), ctx.db.get(response.donorId)]);
    if (!request || request.status === 'closed' || !donor) return null;
    if (neededBy !== undefined && request.neededBy !== neededBy) return null;
    const settings = await getSettings(ctx);
    const now = Date.now();
    const asked = response.stillComingAskedAt;
    if (asked !== undefined && (asked >= at || now < asked + settings.stillComingAnswerMin * MINUTE_MS)) return null;
    await ctx.db.patch(responseId, { stillComingAskedAt: now });
    await logEvent(ctx, {
      name: 'still_coming_asked',
      isDemo: request.isDemo,
      requestId: request._id,
      actorRole: 'system',
    });
    const { place } = await requestPlaceNames(ctx, request);
    await sendAlert(ctx, {
      recipientId: donor._id,
      template: 'NTF-08',
      requestId: request._id,
      ...stillComingText(place[donor.language], donor.language),
      url: `/alerts/${request._id}`,
      androidChannel: 'blood-requests',
      isDemo: request.isDemo,
    });
    await ctx.scheduler.runAt(now + settings.stillComingAnswerMin * MINUTE_MS, internal.lifecycle.stillComingTimeout, {
      responseId,
      askedAt: now,
    });
    return null;
  },
});

/** S-16 after NTF-08. Only for that question: a newer question or any answer since then stops it. */
export const stillComingTimeout = internalMutation({
  args: { responseId: v.id('responses'), askedAt: v.number() },
  handler: async (ctx, { responseId, askedAt }) => {
    const response = await ctx.db.get(responseId);
    if (!response || response.state !== 'confirmed') return null;
    if (response.stillComingAskedAt !== askedAt || !stillComingOpen(response)) return null;
    const request = await ctx.db.get(response.requestId);
    if (!request || request.status === 'closed') return null;
    await replaceDonor(ctx, request, await getSettings(ctx), Date.now(), true);
    return null;
  },
});

/**
 * S-17 after needed-by (specs §6.6, scheduled by `requests.create`): a request still open closes as `expired`, and the
 * family is asked "Did the donation happen?" (NTF-10) at once if a donor held a place. Run early — needed-by moved
 * later, or S-17 grew — it waits for the new time instead.
 */
export const autoClose = internalMutation({
  args: { requestId: v.id('requests') },
  handler: async (ctx, { requestId }) => {
    const request = await ctx.db.get(requestId);
    if (!request || request.status === 'closed') return null;
    const settings = await getSettings(ctx);
    const now = Date.now();
    const due = autoCloseAt(request.neededBy, settings);
    if (now < due) {
      await ctx.scheduler.runAt(due, internal.lifecycle.autoClose, { requestId });
      return null;
    }
    await closeRequest(ctx, { request, reason: 'expired', actorRole: 'system', settings, now });
    await promptOutcomes(ctx, { ...request, status: 'closed', closeReason: 'expired', closedAt: now }, 1, true);
    return null;
  },
});

/**
 * "Did the donation happen?" (NTF-10 → SCR-M09; specs §6.6, Q-033): round 1 is the prompt, round 2 the one reminder
 * S-19b later — each only to whoever still owes an answer and has not had that many. Nothing for a request that was
 * reopened since (its next close plans a new prompt).
 */
export const confirmationPrompt = internalMutation({
  args: { requestId: v.id('requests'), round: v.union(v.literal(1), v.literal(2)) },
  handler: async (ctx, { requestId, round }) => {
    const request = await ctx.db.get(requestId);
    if (!request || request.status !== 'closed') return null;
    const owing = await promptOutcomes(ctx, request, round);
    if (round === 1 && owing > 0) {
      const settings = await getSettings(ctx);
      await ctx.scheduler.runAt(confirmReminderAt(Date.now(), settings), internal.lifecycle.confirmationPrompt, {
        requestId,
        round: 2,
      });
    }
    return null;
  },
});
