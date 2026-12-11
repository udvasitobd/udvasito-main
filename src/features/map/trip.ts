/**
 * A shared trip as the donor's phone keeps it (F-410, SCR-D08, Q-096): what it needs to decide, position by position,
 * whether to send one. Pure — the phone's location and storage are in `tripStore.ts` and `tripWatch.ts`.
 *
 * Where the trip started stays on this phone: nothing is sent until the donor is S-42 metres away from it, unless the
 * hospital is that near.
 */
import { maySend, tripPosition } from '@convex/rules/map';

export type Point = { lat: number; lng: number };

export type TripRecord = {
  tripId: string;
  endsAt: number;
  start: Point;
  /** The listed hospital; null for a place that is not on our list (then a trip never ends by arriving). */
  hospital: Point | null;
  updateSec: number;
  tripArriveMeters: number;
  tripStartHideMeters: number;
  /** When the last position was sent. */
  sentAt: number | null;
};

export type TripStep = { do: 'wait' } | { do: 'end' } | { do: 'send'; position: Point };

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const isPoint = (value: unknown): value is Point =>
  typeof value === 'object' && value !== null && isNumber((value as Point).lat) && isNumber((value as Point).lng);

/** What to do with a new position: nothing yet, send it (rounded), or end — the trip's time is over. */
export function tripStep(trip: TripRecord, point: Point, now: number): TripStep {
  if (now >= trip.endsAt) return { do: 'end' };
  if (trip.sentAt !== null && now - trip.sentAt < trip.updateSec * 1000) return { do: 'wait' };
  const position = tripPosition(point);
  if (!position || !maySend(point, trip.start, trip.hospital, trip)) return { do: 'wait' };
  return { do: 'send', position };
}

/** The stored trip, or null when it is damaged or over (a phone switched off during a trip). */
export function readTrip(raw: string | null, now: number): TripRecord | null {
  if (!raw) return null;
  try {
    const trip = JSON.parse(raw) as TripRecord;
    const whole =
      typeof trip.tripId === 'string' &&
      isNumber(trip.endsAt) &&
      isPoint(trip.start) &&
      (trip.hospital === null || isPoint(trip.hospital)) &&
      isNumber(trip.updateSec) &&
      isNumber(trip.tripArriveMeters) &&
      isNumber(trip.tripStartHideMeters) &&
      (trip.sentAt === null || isNumber(trip.sentAt));
    return whole && trip.endsAt > now ? trip : null;
  } catch {
    return null;
  }
}
