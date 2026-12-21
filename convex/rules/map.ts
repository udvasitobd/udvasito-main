/**
 * The map view and the shared trip (F-409, F-410, Q-096) — pure TypeScript, no Convex imports.
 *
 * The requester's map shows numbers per thana, never people: donors who could give for this request today, exact blood
 * group only, nearest thana first, and no number at all when a thana has fewer than S-41 of them.
 *
 * A trip is one confirmed donor's latest position on the way, rounded to about 100 m so it never names a house; it
 * ends near the hospital (S-40) or after S-38 at the latest.
 */
import { groupsFor, type RequestGroup } from './compatibility';
import type { EligibilityRules } from './eligibility';
import { distanceKm, insideBangladesh } from './places';
import { fitsRequest, type Fitting, type FittingRequest } from './ranking';
import type { Settings } from './settings';

type Point = { lat: number; lng: number };

/** The donor groups the map counts: what the request asks for, never "compatible" ones ("not sure" → none). */
export function mapGroups(group: RequestGroup, component: FittingRequest['component']): string[] {
  return groupsFor(group, component, false, { compatibleInFinalWave: false }).exact;
}

export type ReadyPlace = { placeId: string; km: number; count: number };

/**
 * How many donors could give for this request today, per thana with at least one, nearest first. `places` maps a
 * thana to its centre; a thana without one is left out, never guessed.
 */
export function readyByPlace(
  donors: readonly Fitting[],
  request: FittingRequest & { bloodGroup: RequestGroup; point: Point },
  places: ReadonlyMap<string, Point>,
  rules: EligibilityRules,
  now: number,
): ReadyPlace[] {
  const allowed = new Set(mapGroups(request.bloodGroup, request.component));
  const counts = new Map<string, number>();
  for (const donor of donors)
    if (fitsRequest(donor, request, allowed, rules, now))
      counts.set(donor.upazilaId, (counts.get(donor.upazilaId) ?? 0) + 1);
  const ready: ReadyPlace[] = [];
  for (const [placeId, count] of counts) {
    const centre = places.get(placeId);
    if (centre) ready.push({ placeId, count, km: distanceKm(centre, request.point) });
  }
  return ready.sort((a, b) => a.km - b.km || (a.placeId < b.placeId ? -1 : 1));
}

/** The number the requester may see, or null for "fewer than S-41": one or two donors in a thana could be recognised. */
export function shownCount(count: number, rules: Pick<Settings, 'mapCountMin'>): number | null {
  return count >= rules.mapCountMin ? count : null;
}

/** 3 decimals ≈ 100 m: near enough to see someone coming, too coarse to point at a house. */
const POSITION_DECIMALS = 1000;

/** A position as it may be sent and stored; null when it is not a place in Bangladesh. */
export function tripPosition(point: Point): Point | null {
  if (!insideBangladesh(point.lat, point.lng)) return null;
  return {
    lat: Math.round(point.lat * POSITION_DECIMALS) / POSITION_DECIMALS,
    lng: Math.round(point.lng * POSITION_DECIMALS) / POSITION_DECIMALS,
  };
}

export function tripEndsAt(startedAt: number, rules: Pick<Settings, 'tripMaxMinutes'>): number {
  return startedAt + rules.tripMaxMinutes * 60 * 1000;
}

/** Near enough to a listed hospital to count as arrived (S-40). */
export function hasArrived(position: Point, hospital: Point, rules: Pick<Settings, 'tripArriveMeters'>): boolean {
  return distanceKm(position, hospital) * 1000 <= rules.tripArriveMeters;
}

/**
 * Whether the phone sends this position at all (S-42): never near where the trip started — often the donor's home —
 * unless the hospital is that near. The start stays on the phone.
 */
export function maySend(
  position: Point,
  start: Point,
  hospital: Point | null,
  rules: Pick<Settings, 'tripArriveMeters' | 'tripStartHideMeters'>,
): boolean {
  if (hospital && hasArrived(position, hospital, rules)) return true;
  return distanceKm(position, start) * 1000 >= rules.tripStartHideMeters;
}

/**
 * Sooner after the last stored position than S-39 allows. Phones' timers are not exact, so a second's grace keeps a
 * phone that sends every S-39 seconds from losing every other position.
 */
export function movedTooSoon(
  positionAt: number | undefined,
  now: number,
  rules: Pick<Settings, 'tripUpdateSec'>,
): boolean {
  return positionAt !== undefined && now - positionAt < (rules.tripUpdateSec - 1) * 1000;
}
