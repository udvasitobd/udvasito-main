/**
 * Request lifecycle jobs — specs §6.6, PRD §5.5. "Still coming?": S-15 after a donor's confirmation and S-15c before
 * needed-by (`_lib/slots.ts` schedules both), a confirmed donor gets NTF-08. With no answer within S-16 the first
 * standby donor moves up in addition — the silent donor stays confirmed — or the next wave runs now (Q-031). Every
 * job re-checks state first, so a late or repeated run changes nothing.
 */
import { v } from 'convex/values';

import { internal } from './_generated/api';
import { internalMutation } from './_generated/server';
import { stillComingText } from './_lib/alertText';
import { sendAlert } from './_lib/push';
import { requestPlaceNames } from './_lib/requestPlace';
import { getSettings } from './_lib/settings';
import { replaceDonor } from './_lib/slots';
import { stillComingOpen } from './rules/responses';

const MINUTE_MS = 60 * 1000;

/** `at` = the check's planned time: a check that already asked (a retry) does nothing. */
export const stillComingCheck = internalMutation({
  args: { responseId: v.id('responses'), at: v.number() },
  handler: async (ctx, { responseId, at }) => {
    const response = await ctx.db.get(responseId);
    if (!response || response.state !== 'confirmed') return null;
    if (response.stillComingAskedAt !== undefined && response.stillComingAskedAt >= at) return null;
    const [request, donor] = await Promise.all([ctx.db.get(response.requestId), ctx.db.get(response.donorId)]);
    if (!request || request.status === 'closed' || !donor) return null;
    const settings = await getSettings(ctx);
    const now = Date.now();
    await ctx.db.patch(responseId, { stillComingAskedAt: now });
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
