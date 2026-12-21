/**
 * Shared trips (F-410, Q-096): a confirmed donor's way to the hospital, shown to the request's own requester only. One
 * row per trip with the latest position, rounded (`rules/map.ts`); ending a trip deletes the row — the position is
 * never kept, logged or put in an event.
 *
 * `endTrip` is called wherever a confirmed place ends. `activeTrip` checks the same facts again on every read, so a
 * trip is never shown after its end even if a path forgot to delete it; `trips.expire` removes what is left.
 */
import type { Doc, Id } from '../_generated/dataModel';
import type { MutationCtx, QueryCtx } from '../_generated/server';
import { logEvent } from './events';
import { heldByVolunteer } from './requestFacts';

export type TripEnd = 'arrived' | 'stopped' | 'withdrew' | 'closed' | 'blocked' | 'expired' | 'deleted';

/** The response's trip row, if any (by_response). */
export async function tripOf(ctx: QueryCtx, responseId: Id<'responses'>): Promise<Doc<'trips'> | null> {
  return await ctx.db
    .query('trips')
    .withIndex('by_response', (q) => q.eq('responseId', responseId))
    .first();
}

/**
 * Whether a donor with this answer may share a trip for this request now, and a running one may be seen: a confirmed
 * place on an open request whose family has the app (a volunteer's post not taken over yet has no family to show it
 * to — and a volunteer never sees a donor's position), with contact details not paused after a report.
 */
export function tripAllowed(request: Doc<'requests'>, response: Doc<'responses'>): boolean {
  return (
    response.state === 'confirmed' &&
    response.requestId === request._id &&
    request.status !== 'closed' &&
    !request.hiddenByModerator &&
    !request.revealsFrozen &&
    !heldByVolunteer(request)
  );
}

/** The response's trip while it runs; null once anything above no longer holds or its time is over. */
export async function activeTrip(
  ctx: QueryCtx,
  request: Doc<'requests'>,
  response: Doc<'responses'>,
  now: number,
): Promise<Doc<'trips'> | null> {
  if (!tripAllowed(request, response)) return null;
  const trip = await tripOf(ctx, response._id);
  return trip && trip.endsAt > now ? trip : null;
}

async function removeTrip(ctx: MutationCtx, trip: Doc<'trips'>, requestId: Id<'requests'> | null, reason: TripEnd) {
  await ctx.db.delete(trip._id);
  await logEvent(ctx, {
    name: 'trip_ended',
    isDemo: trip.isDemo,
    ...(requestId ? { requestId } : {}),
    props: { reason },
  });
}

/** Ends the response's trip and deletes its position; nothing happens without one. */
export async function endTrip(
  ctx: MutationCtx,
  response: Pick<Doc<'responses'>, '_id' | 'requestId'>,
  reason: TripEnd,
): Promise<void> {
  const trip = await tripOf(ctx, response._id);
  if (trip) await removeTrip(ctx, trip, response.requestId, reason);
}

/** Ends every trip of one donor (a new one starts, or the account goes). */
export async function endTripsOf(ctx: MutationCtx, donorId: Id<'profiles'>, reason: TripEnd): Promise<void> {
  const trips = await ctx.db
    .query('trips')
    .withIndex('by_donor', (q) => q.eq('donorId', donorId))
    .collect();
  for (const trip of trips) await removeTrip(ctx, trip, await requestIdOf(ctx, trip), reason);
}

/** Ends the trips of every donor confirmed on a request that closes. */
export async function endTripsOn(ctx: MutationCtx, requestId: Id<'requests'>): Promise<void> {
  const confirmed = await ctx.db
    .query('responses')
    .withIndex('by_request_state', (q) => q.eq('requestId', requestId).eq('state', 'confirmed'))
    .collect();
  for (const response of confirmed) await endTrip(ctx, response, 'closed');
}

async function requestIdOf(ctx: QueryCtx, trip: Doc<'trips'>): Promise<Id<'requests'> | null> {
  return (await ctx.db.get(trip.responseId))?.requestId ?? null;
}

/** Trips deleted per run; more are finished by the next run. */
const EXPIRE_BATCH = 100;

/** Deletes the trips whose time is over (S-38). Returns true when there may be more. */
export async function expireTrips(ctx: MutationCtx, now: number): Promise<boolean> {
  const due = await ctx.db
    .query('trips')
    .withIndex('by_ends', (q) => q.lte('endsAt', now))
    .take(EXPIRE_BATCH);
  for (const trip of due) await removeTrip(ctx, trip, await requestIdOf(ctx, trip), 'expired');
  return due.length === EXPIRE_BATCH;
}
