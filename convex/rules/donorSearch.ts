/**
 * A volunteer's donor search and "Ask this donor" (F-705, story V10, SCR-V03 item 4, Q-048) 🩺. Pure TypeScript, no
 * Convex imports. Results never carry a number; the donor's own choices (availability, travel range, verified-only,
 * daily cap, quiet hours) decide whether they may be asked, as they decide a wave (PRD §5.3).
 */
import { BLOOD_GROUPS, groupsFor, type BloodGroup, type RequestGroup } from './compatibility';
import { canDonate, type Component, type DonationHistory, type EligibilityRules } from './eligibility';
import { inQuietHours } from './time';

const HOUR_MS = 60 * 60 * 1000;

/**
 * Groups a volunteer may search and ask for a request (SCR-V03 "group default = compatible per PRD §5.2"): the exact
 * group and, for whole blood, every red-cell-compatible group; platelets exact only. "Any group" and "Not sure": every
 * group (the volunteer learns the group from the family).
 */
export function searchableGroups(group: RequestGroup, component: Component): BloodGroup[] {
  if (group === 'any' || group === 'not_sure') return [...BLOOD_GROUPS];
  const { exact, compatible } = groupsFor(group, component, true, { compatibleInFinalWave: true });
  return [...exact, ...compatible];
}

/** The donor fields the search and the ask look at (a donor profile joined with its person). */
export type SearchDonor = DonationHistory & {
  /** "unknown" donors are never live, so never shown or asked. */
  bloodGroup: BloodGroup | 'unknown';
  /** The whole live rule, run again now (the stored flag can lag). */
  live: boolean;
  availability: 'available' | 'paused' | 'unavailable';
  plateletOptIn: boolean;
  dateOfBirth: string;
  districtId: string;
  upazilaId: string;
  travelRange: 'thana' | 'district';
  verifiedRequestsOnly: boolean;
  alertsToday: number;
  alertCapPerDay: number;
  quietStart: string;
  quietEnd: string;
  urgentOverride: boolean;
};

export type SearchRequest = {
  component: Component;
  urgency: 'now' | 'today' | 'later';
  verified: boolean;
  districtId: string;
  upazilaId: string;
};

/** The switches on SCR-V03 "Find donors". */
export type SearchSwitches = { availableNow: boolean; eligibleNow: boolean; platelets: boolean };

/** Whether a donor of `group` may be searched and asked for this request. */
export function searchableGroup(
  donorGroup: BloodGroup | 'unknown',
  group: RequestGroup,
  component: Component,
): donorGroup is BloodGroup {
  return donorGroup !== 'unknown' && searchableGroups(group, component).includes(donorGroup);
}

/** May give this component now (age and donation interval, PRD §5.1). */
export function eligibleNow(donor: SearchDonor, component: Component, now: number, rules: EligibilityRules): boolean {
  return canDonate(donor, component, now, rules, donor.dateOfBirth).ok;
}

/** Whether a live donor shows in the results with these switches on. */
export function inResults(
  donor: SearchDonor,
  request: Pick<SearchRequest, 'component'>,
  switches: SearchSwitches,
  now: number,
  rules: EligibilityRules,
): boolean {
  if (!donor.live) return false;
  if (switches.availableNow && donor.availability !== 'available') return false;
  if (switches.platelets && !donor.plateletOptIn) return false;
  return !switches.eligibleNow || eligibleNow(donor, request.component, now, rules);
}

export type AskRefusal =
  'not_available' | 'platelets' | 'not_eligible' | 'travel' | 'verified_only' | 'alert_cap' | 'quiet_hours';

/**
 * Why this donor can't be asked for this request now, or null. The group, blocks and "already asked" are checked by
 * the caller; travel range counts from the donor's own area as in a wave.
 */
export function askRefusal(
  donor: SearchDonor,
  request: SearchRequest,
  now: number,
  rules: EligibilityRules,
): AskRefusal | null {
  if (!donor.live || donor.availability !== 'available') return 'not_available';
  if (request.component === 'platelets' && !donor.plateletOptIn) return 'platelets';
  if (!eligibleNow(donor, request.component, now, rules)) return 'not_eligible';
  const reaches =
    donor.travelRange === 'thana' ? donor.upazilaId === request.upazilaId : donor.districtId === request.districtId;
  if (!reaches) return 'travel';
  if (donor.verifiedRequestsOnly && !request.verified) return 'verified_only';
  if (donor.alertsToday >= donor.alertCapPerDay) return 'alert_cap';
  if (inQuietHours(now, donor.quietStart, donor.quietEnd) && !(request.urgency === 'now' && donor.urgentOverride))
    return 'quiet_hours';
  return null;
}

/** Results shown at most (Q-048): the list stays short enough to read on a phone. */
export const SEARCH_RESULTS_MAX = 50;

export type ResultOrder = {
  donorProfileId: string;
  canAsk: boolean;
  eligible: boolean;
  exact: boolean;
  lastActive: number;
};

/** Askable first, then eligible, then the exact group, then the most recently active; ties by id (stable). */
export function compareResults(a: ResultOrder, b: ResultOrder): number {
  return (
    Number(b.canAsk) - Number(a.canAsk) ||
    Number(b.eligible) - Number(a.eligible) ||
    Number(b.exact) - Number(a.exact) ||
    b.lastActive - a.lastActive ||
    (a.donorProfileId < b.donorProfileId ? -1 : a.donorProfileId > b.donorProfileId ? 1 : 0)
  );
}

/** "Last active" to the hour — enough to judge, never a live trace of someone's phone use. */
export function lastActiveHour(lastActiveAt: number): number {
  return Math.floor(lastActiveAt / HOUR_MS) * HOUR_MS;
}
