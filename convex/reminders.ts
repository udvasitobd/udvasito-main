/**
 * Helpful reminders (F-505, US-D11, Q-084; switch `reminders`) — the daily 03:00 Asia/Dhaka job (specs §6.6):
 * NTF-11 "You can donate again from today" to live, available donors whose rest ends today, and NTF-12 "Still available
 * to donate?" to live, available donors who have not confirmed or changed their availability for S-28 days (then again
 * every S-28 days until they answer). Each reminder is planned for the end of the quiet hours (S-21) and of the donor's
 * own, and checked again when it goes. Who and when: `rules/reminders.ts`. The stored `live` flag can lag behind the
 * rule (a suspension, a new consent version), so the whole live rule runs again before a reminder is planned and when it
 * goes, as in matching. Practice donors are treated alike.
 */
import { v } from 'convex/values';

import { internal } from './_generated/api';
import type { Doc } from './_generated/dataModel';
import { internalMutation, type MutationCtx } from './_generated/server';
import { eligibleAgainText, stillAvailableText } from './_lib/alertText';
import { isLiveNow } from './_lib/donors';
import { getSetting, getSettings } from './_lib/settings';
import { sendAlert } from './_lib/push';
import {
  askStillAvailable,
  eligibleAgainStillDue,
  eligibleAgainToday,
  reminderSendAt,
  staleBefore,
  stillAvailableNudgeDue,
} from './rules/reminders';
import type { Settings } from './rules/settings';
import { addDays, dhakaDate, dhakaMidnight } from './rules/time';

/** Donor rows read per transaction; each part of the job continues itself until it has seen every one. */
const REMINDER_BATCH = 100;

const cursor = v.union(v.string(), v.null());
/** NTF-12 has two lists: donors never asked (`first`), and donors asked S-28 days ago or more who did not answer. */
const round = v.union(v.literal('first'), v.literal('again'));

/** The cron entry: one run per day, nothing while the switch is off. The time `now` is fixed for the whole run. */
export const daily = internalMutation({
  args: {},
  handler: async (ctx) => {
    if (!(await getSetting(ctx, 'features')).reminders) return null;
    const now = Date.now();
    await ctx.scheduler.runAfter(0, internal.reminders.eligibleAgain, { now, cursor: null });
    await ctx.scheduler.runAfter(0, internal.reminders.stillAvailable, { now, round: 'first', cursor: null });
    await ctx.scheduler.runAfter(0, internal.reminders.stillAvailable, { now, round: 'again', cursor: null });
    return null;
  },
});

/** NTF-11: the donors whose `eligibleFrom` falls on today (Dhaka). */
export const eligibleAgain = internalMutation({
  args: { now: v.number(), cursor },
  handler: async (ctx, { now, cursor }) => {
    const today = dhakaDate(now);
    const page = await ctx.db
      .query('donorProfiles')
      .withIndex('by_eligible', (q) =>
        q.gte('eligibleFrom', dhakaMidnight(today)).lt('eligibleFrom', dhakaMidnight(addDays(today, 1))),
      )
      .paginate({ cursor, numItems: REMINDER_BATCH });
    const settings = await getSettings(ctx);
    for (const donor of page.page) {
      if (!eligibleAgainToday(donor, now) || !(await liveNow(ctx, donor, now, settings))) continue;
      await ctx.scheduler.runAt(reminderSendAt(now, settings.quietHours, donor), internal.reminders.send, {
        donorId: donor._id,
        template: 'NTF-11',
        eligibleFrom: donor.eligibleFrom,
      });
    }
    if (!page.isDone) {
      await ctx.scheduler.runAfter(0, internal.reminders.eligibleAgain, { now, cursor: page.continueCursor });
    }
    return null;
  },
});

/**
 * NTF-12: live, available donors whose last answer is S-28 days old (`by_nudge` reads only them, and the rows of
 * donors still resting after a donation). The nudge is recorded at once (`availabilityNudgedAt`), so the next one is
 * due S-28 days later; an answer clears it (`donors.setAvailability`, `donors.confirmStillAvailable`).
 */
export const stillAvailable = internalMutation({
  args: { now: v.number(), round, cursor },
  handler: async (ctx, { now, round, cursor }) => {
    const settings = await getSettings(ctx);
    const days = settings.availabilityNudgeDays;
    const before = staleBefore(now, days);
    const page = await ctx.db
      .query('donorProfiles')
      .withIndex('by_nudge', (q) =>
        round === 'first'
          ? q
              .eq('live', true)
              .eq('availability', 'available')
              .eq('availabilityNudgedAt', undefined)
              .lt('availabilityConfirmedAt', before)
          : q
              .eq('live', true)
              .eq('availability', 'available')
              .gte('availabilityNudgedAt', 0)
              .lt('availabilityNudgedAt', before),
      )
      .paginate({ cursor, numItems: REMINDER_BATCH });
    for (const donor of page.page) {
      if (!stillAvailableNudgeDue(donor, now, days) || !(await liveNow(ctx, donor, now, settings))) continue;
      await ctx.db.patch(donor._id, { availabilityNudgedAt: now });
      await ctx.scheduler.runAt(reminderSendAt(now, settings.quietHours, donor), internal.reminders.send, {
        donorId: donor._id,
        template: 'NTF-12',
      });
    }
    if (!page.isDone) {
      await ctx.scheduler.runAfter(0, internal.reminders.stillAvailable, { now, round, cursor: page.continueCursor });
    }
    return null;
  },
});

/** Sends one planned reminder — unless the switch went off or the donor's answer, availability or rest changed since. */
export const send = internalMutation({
  args: {
    donorId: v.id('donorProfiles'),
    template: v.union(v.literal('NTF-11'), v.literal('NTF-12')),
    eligibleFrom: v.optional(v.number()),
  },
  handler: async (ctx, { donorId, template, eligibleFrom }) => {
    const settings = await getSettings(ctx);
    if (!settings.features.reminders) return null;
    const donor = await ctx.db.get(donorId);
    const profile = donor && (await ctx.db.get(donor.profileId));
    if (!donor || !profile) return null;
    const now = Date.now();
    const due =
      template === 'NTF-11'
        ? eligibleFrom !== undefined && eligibleAgainStillDue(donor, eligibleFrom)
        : askStillAvailable(donor, now, settings.availabilityNudgeDays);
    if (!due || !isLiveNow(profile, donor, now, settings)) return null;
    const text = template === 'NTF-11' ? eligibleAgainText(profile.language) : stillAvailableText(profile.language);
    await sendAlert(ctx, {
      recipientId: profile._id,
      template,
      ...text,
      url: '/donor',
      androidChannel: 'updates',
      isDemo: donor.isDemo,
    });
    return null;
  },
});

async function liveNow(
  ctx: MutationCtx,
  donor: Doc<'donorProfiles'>,
  now: number,
  settings: Settings,
): Promise<boolean> {
  const profile = await ctx.db.get(donor.profileId);
  return profile !== null && isLiveNow(profile, donor, now, settings);
}
