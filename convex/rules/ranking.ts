/**
 * Who is alerted about a blood request, and in what order — PRD §5.3, specs §6.10. Pure TypeScript, no Convex imports.
 *
 * Filter: live, available, eligible today for the component, the right group (compatible groups only in the final
 * wave), platelet opt-in for platelets, not the requester, not blocked either way, not already alerted, inside the
 * donor's own travel range, under the donor's daily alert cap (S-20), outside the donor's quiet hours (S-21) unless the
 * request is "Now" and the donor allows urgent alerts, and only slip-verified requests for "verified requests only".
 *
 * Rank by place: same thana as the request → neighbouring thanas (centres within S-32 km, pre-computed by the places
 * seed) → the rest of the district. Both travel ranges end at the donor's own district ("Hospitals in my
 * thana/upazila" / "Hospitals anywhere in my district"), so PRD §5.3's "same division → wider" tiers can never hold a
 * donor and are not modelled.
 *
 * Inside a tier (PRD §5.3 tie-breakers, Q-029): donors past the no-show penalty (S-37) last; exact group before
 * compatible; most recently active by calendar day; fewer alerts in the last 7 days (spreads the load, protects
 * rare-group donors); fewer no-shows; then nearest and a stable id order so the result is deterministic.
 */
import { groupsFor, type BloodGroup, type RequestGroup } from './compatibility';
import { canDonate, type Component, type DonationHistory, type EligibilityRules } from './eligibility';
import { distanceKm } from './places';
import type { Settings } from './settings';
import { DAY_MS, dhakaDate, inQuietHours } from './time';

type Point = { lat: number; lng: number };

/**
 * PRD §5.3 tie-breaker "fewer alerts received in the last 7 days": the window is part of the ranking rule's definition,
 * not a §5.2 setting (Q-037); the server counts the alerts in it and passes `alertsLast7Days` in.
 */
export const LOAD_SPREAD_DAYS = 7;

/** A donor profile joined with the profile fields matching needs (ids are strings so this stays Convex-free). */
export type Candidate = DonationHistory & {
  donorProfileId: string;
  profileId: string;
  bloodGroup: BloodGroup | 'unknown';
  districtId: string;
  upazilaId: string;
  travelRange: 'thana' | 'district';
  availability: 'available' | 'paused' | 'unavailable';
  plateletOptIn: boolean;
  live: boolean;
  isDemo: boolean;
  /** "YYYY-MM-DD" from the profile (age is checked on the day of the alert). */
  dateOfBirth: string;
  lastActiveAt: number;
  /** The donor blocked the requester, or the requester blocked the donor. */
  blocked: boolean;
  /** Request alerts (NTF-01 / NTF-02) the donor received since 00:00 today (Dhaka) and in the last 7 days. */
  alertsToday: number;
  alertsLast7Days: number;
  /** The donor's own limits (default S-20 / S-21; editable in SCR-D05 when that ships). */
  alertCapPerDay: number;
  quietStart: string;
  quietEnd: string;
  urgentOverride: boolean;
  verifiedRequestsOnly: boolean;
  /** When the donor was marked "not responding" or stayed silent (PRD §5.5). */
  noShowAt: readonly number[];
};

export type MatchRequest = {
  requesterId: string;
  bloodGroup: RequestGroup;
  component: Component;
  urgency: 'now' | 'today' | 'later';
  /** Hospital slip verified (`verifiedBadge`) — what "verified requests only" donors wait for. */
  verified: boolean;
  districtId: string;
  upazilaId: string;
  /** Thanas whose centre is within S-32 km of the request's thana (its `neighbourIds`). */
  neighbours: ReadonlySet<string>;
  point: Point;
  isDemo: boolean;
};

/** 0 = same thana, 1 = neighbouring thana, 2 = elsewhere in the district. */
export type PlaceTier = 0 | 1 | 2;

export type Ranked = Candidate & { km: number; exact: boolean; tier: PlaceTier };

export type RankingRules = EligibilityRules & Pick<Settings, 'compatibleInFinalWave' | 'noShowPenalty'>;

export type RankOptions = {
  /** Compatible groups join only in the final wave (S-10 / S-11). */
  finalWave: boolean;
  /** Donor profiles already alerted for this request. */
  alreadyNotified: ReadonlySet<string>;
};

function placeTier(candidate: Candidate, request: MatchRequest): PlaceTier {
  if (candidate.upazilaId === request.upazilaId) return 0;
  return request.neighbours.has(candidate.upazilaId) ? 1 : 2;
}

/** No-shows inside the S-37 window. */
export function recentNoShows(
  noShowAt: readonly number[],
  now: number,
  rules: Pick<Settings, 'noShowPenalty'>,
): number {
  const since = now - rules.noShowPenalty.days * DAY_MS;
  return noShowAt.filter((at) => at > since && at <= now).length;
}

/** What a donor needs to fit a request at all — the map's numbers (F-409) count these donors, alerts limit them further. */
export type Fitting = DonationHistory &
  Pick<
    Candidate,
    | 'profileId'
    | 'bloodGroup'
    | 'districtId'
    | 'upazilaId'
    | 'travelRange'
    | 'availability'
    | 'plateletOptIn'
    | 'live'
    | 'isDemo'
    | 'dateOfBirth'
    | 'blocked'
    | 'verifiedRequestsOnly'
  >;
export type FittingRequest = Pick<
  MatchRequest,
  'requesterId' | 'component' | 'verified' | 'districtId' | 'upazilaId' | 'isDemo'
>;

/** True when this donor could give for this request today: every rule except the alert limits of the moment. */
export function fitsRequest(
  c: Fitting,
  request: FittingRequest,
  allowed: ReadonlySet<string>,
  rules: EligibilityRules,
  now: number,
): boolean {
  if (c.isDemo !== request.isDemo) return false; // practice and real never meet (CLAUDE.md rule 6)
  if (!c.live || c.availability !== 'available') return false;
  if (c.profileId === request.requesterId || c.blocked) return false;
  if (!allowed.has(c.bloodGroup)) return false;
  if (request.component === 'platelets' && !c.plateletOptIn) return false;
  if (c.districtId !== request.districtId) return false;
  if (c.travelRange === 'thana' && c.upazilaId !== request.upazilaId) return false;
  if (c.verifiedRequestsOnly && !request.verified) return false;
  return canDonate(c, request.component, now, rules, c.dateOfBirth).ok;
}

/** True when the filter above leaves this donor out. */
function leftOut(
  c: Candidate,
  request: MatchRequest,
  allowed: ReadonlySet<string>,
  rules: RankingRules,
  now: number,
  options: RankOptions,
): boolean {
  if (options.alreadyNotified.has(c.donorProfileId)) return true;
  if (c.alertsToday >= c.alertCapPerDay) return true;
  if (inQuietHours(now, c.quietStart, c.quietEnd) && !(request.urgency === 'now' && c.urgentOverride)) return true;
  return !fitsRequest(c, request, allowed, rules, now);
}

const byId = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * A donor's "Only alert me for verified requests" (SCR-D05, Q-087) counts only while slip checks can verify a request
 * (`features.slips`): without them no request is ever verified, so the choice would silence the donor. The stored
 * choice comes back with the slip checks. Matching and a volunteer's donor search both use it.
 */
export function verifiedOnlyApplies(choice: boolean, slipsOn: boolean): boolean {
  return choice && slipsOn;
}

/** The donors to alert, best first. `places` maps a thana id to its centre (distance to the hospital point). */
export function rankCandidates(
  candidates: readonly Candidate[],
  request: MatchRequest,
  places: ReadonlyMap<string, Point>,
  rules: RankingRules,
  now: number,
  options: RankOptions,
): Ranked[] {
  const { exact, compatible } = groupsFor(request.bloodGroup, request.component, options.finalWave, rules);
  const exactSet = new Set<string>(exact);
  const allowed = new Set<string>([...exact, ...compatible]);
  const ranked: (Ranked & { penalised: boolean; noShows: number; activeDay: string })[] = [];
  for (const c of candidates) {
    if (leftOut(c, request, allowed, rules, now, options)) continue;
    const home = places.get(c.upazilaId);
    if (!home) continue; // every donor's thana is seeded; a missing one is a data error, never a guess
    const noShows = recentNoShows(c.noShowAt, now, rules);
    ranked.push({
      ...c,
      km: distanceKm(home, request.point),
      exact: exactSet.has(c.bloodGroup),
      tier: placeTier(c, request),
      penalised: noShows >= rules.noShowPenalty.count,
      noShows,
      activeDay: dhakaDate(c.lastActiveAt),
    });
  }
  ranked.sort(
    (a, b) =>
      a.tier - b.tier ||
      Number(a.penalised) - Number(b.penalised) ||
      Number(b.exact) - Number(a.exact) ||
      byId(b.activeDay, a.activeDay) ||
      a.alertsLast7Days - b.alertsLast7Days ||
      a.noShows - b.noShows ||
      a.km - b.km ||
      byId(a.donorProfileId, b.donorProfileId),
  );
  return ranked.map(({ penalised: _p, noShows: _n, activeDay: _d, ...rest }) => rest);
}
