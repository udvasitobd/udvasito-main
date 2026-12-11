/**
 * Share my trip (F-410, US-D17, Q-096; SCR-D08): a confirmed donor shows the request's own requester where they are on
 * the way, for at most S-38 minutes. Only while `features.mapView` and `features.liveTrip` are on. The first trip per
 * consent version needs its own consent. Positions arrive rounded, are rounded again here, and only the latest is
 * kept; the row is deleted when the trip ends (`_lib/trips.ts`). Nothing here logs or returns a position.
 */
import { v } from 'convex/values';

import { internal } from './_generated/api';
import type { Doc } from './_generated/dataModel';
import { internalMutation, type MutationCtx, type QueryCtx } from './_generated/server';
import { donorMutation } from './_lib/auth';
import { appError } from './_lib/errors';
import { logEvent } from './_lib/events';
import { rateLimitedError, rateLimiter } from './_lib/rateLimits';
import { requestPoint } from './_lib/requestPlace';
import { getSettings } from './_lib/settings';
import { activeTrip, endTrip, endTripsOf, expireTrips, tripAllowed } from './_lib/trips';
import { myResponse, visibleRequest } from './responses';
import { hasArrived, movedTooSoon, tripEndsAt, tripPosition } from './rules/map';
import type { Settings } from './rules/settings';
import { lang } from './schema';

const sharingOn = ({ features }: Pick<Settings, 'features'>): boolean => features.mapView && features.liveTrip;

/** Whether this person agreed to share trips under the current consent version. */
export async function agreedToTrips(
  ctx: QueryCtx,
  profile: Doc<'profiles'>,
  settings: Pick<Settings, 'consentVersion'>,
): Promise<boolean> {
  const rows = await ctx.db
    .query('consents')
    .withIndex('by_profile_kind', (q) => q.eq('profileId', profile._id).eq('kind', 'live_trip'))
    .collect();
  return rows.some((row) => row.version === settings.consentVersion);
}

/**
 * `trips.start` — "Share my trip". The consent is stored the first time (`consent: true` from the sheet); any other
 * trip of this donor ends. Tapped twice → the running trip. 20 a day per person.
 */
export const start = donorMutation({
  args: { requestId: v.id('requests'), consent: v.optional(v.literal(true)), lang },
  handler: async (ctx, args) => {
    const { profile } = ctx.caller;
    const settings = await getSettings(ctx);
    if (!sharingOn(settings)) throw appError('ERR_NOT_FOUND');
    const response = await myResponse(ctx, args.requestId, ctx.donor._id);
    const request = await visibleRequest(ctx, args.requestId, profile.isDemo);
    if (request.status === 'closed') throw appError('ERR_REQUEST_CLOSED');
    if (request.revealsFrozen) throw appError('ERR_REVEALS_FROZEN');
    if (!tripAllowed(request, response)) throw appError('ERR_NOT_FOUND');
    const now = Date.now();
    const running = await activeTrip(ctx, request, response, now);
    if (running) return { tripId: running._id, endsAt: running.endsAt };

    if (!(await agreedToTrips(ctx, profile, settings))) {
      if (args.consent !== true) throw appError('ERR_CONSENT_REQUIRED');
      await ctx.db.insert('consents', {
        profileId: profile._id,
        kind: 'live_trip',
        version: settings.consentVersion,
        lang: args.lang,
        acceptedAt: now,
      });
    }
    const limit = await rateLimiter.limit(ctx, 'tripStartsPerDay', { key: profile._id });
    if (!limit.ok) throw rateLimitedError(limit.retryAfter);

    await endTripsOf(ctx, profile._id, 'stopped');
    const endsAt = tripEndsAt(now, settings);
    const tripId = await ctx.db.insert('trips', {
      responseId: response._id,
      donorId: profile._id,
      startedAt: now,
      endsAt,
      isDemo: request.isDemo,
    });
    if (response.arrivedAt !== undefined) await ctx.db.patch(response._id, { arrivedAt: undefined });
    await ctx.scheduler.runAt(endsAt, internal.trips.expire, {});
    await logEvent(ctx, {
      name: 'trip_started',
      isDemo: request.isDemo,
      requestId: request._id,
      actorRole: profile.role,
    });
    return { tripId, endsAt };
  },
});

type Moved = { sharing: true } | { sharing: false; reason: 'arrived' | 'ended' };

/** The trip's answer and request while it may go on, else null — its row is deleted then. */
async function runningTrip(ctx: MutationCtx, trip: Doc<'trips'>, settings: Settings, now: number) {
  const response = await ctx.db.get(trip.responseId);
  const request = response ? await ctx.db.get(response.requestId) : null;
  if (!response || !request) {
    await endTripsOf(ctx, trip.donorId, 'closed');
    return null;
  }
  if (sharingOn(settings) && (await activeTrip(ctx, request, response, now))) return { response, request };
  await endTrip(ctx, response, trip.endsAt <= now ? 'expired' : 'closed');
  return null;
}

/**
 * `trips.move` — the phone's latest position, at most one every S-39 seconds. Within S-40 of a listed hospital the trip
 * ends and the time of arrival is kept on the answer. `sharing: false` tells the phone to stop: the trip is over.
 */
export const move = donorMutation({
  args: { tripId: v.id('trips'), lat: v.number(), lng: v.number() },
  handler: async (ctx, args): Promise<Moved> => {
    const trip = await ctx.db.get(args.tripId);
    if (!trip || trip.donorId !== ctx.caller.profile._id) return { sharing: false, reason: 'ended' };
    const now = Date.now();
    const settings = await getSettings(ctx);
    const running = await runningTrip(ctx, trip, settings, now);
    if (!running) return { sharing: false, reason: 'ended' };
    const position = tripPosition(args);
    if (!position) return { sharing: true };

    const place = await requestPoint(ctx, running.request);
    if (place.kind === 'hospital' && hasArrived(position, place, settings)) {
      await ctx.db.patch(running.response._id, { arrivedAt: now });
      await endTrip(ctx, running.response, 'arrived');
      return { sharing: false, reason: 'arrived' };
    }
    if (!movedTooSoon(trip.positionAt, now, settings)) await ctx.db.patch(trip._id, { ...position, positionAt: now });
    return { sharing: true };
  },
});

/** `trips.stop` — "Stop sharing". A trip that is already over, or another person's, changes nothing. */
export const stop = donorMutation({
  args: { tripId: v.id('trips') },
  handler: async (ctx, { tripId }) => {
    const trip = await ctx.db.get(tripId);
    if (trip && trip.donorId === ctx.caller.profile._id) await endTripsOf(ctx, trip.donorId, 'stopped');
    return null;
  },
});

/** Deletes every trip whose time is over: planned at each trip's end, and daily in case one was missed. */
export const expire = internalMutation({
  args: {},
  handler: async (ctx) => {
    if (await expireTrips(ctx, Date.now())) await ctx.scheduler.runAfter(0, internal.trips.expire, {});
    return null;
  },
});
