/**
 * Volunteer duty (specs §6.4, §6.6, PRD §3.2): which areas a volunteer covers. Pure, so unit-tested; Convex code in
 * `convex/_lib/volunteers.ts` loads the rows and asks these questions.
 */

export type Coverage<Id extends string = string> = { upazilaIds: readonly Id[]; districtIds: readonly Id[] };
export type RequestArea<Id extends string = string> = { upazilaId: Id; districtId: Id };

/** A request is in a volunteer's areas when its thana is ticked or its whole district is (NTF-03, the hotline). */
/** What the hotline rotation looks at for one on-duty volunteer (V09). */
export type HotlineCandidate = { lastShownAt: number | null; activeClaims: number };

/**
 * V09 least-busy rotation (specs §6.6 `volunteerHotline`): the volunteer shown longest ago first (never shown before
 * all), then the one with the fewest open cases; at most `max`. Equal ones keep the order given.
 */
export function pickHotline<T extends HotlineCandidate>(candidates: readonly T[], max: number): T[] {
  return [...candidates]
    .sort((a, b) => (a.lastShownAt ?? 0) - (b.lastShownAt ?? 0) || a.activeClaims - b.activeClaims)
    .slice(0, Math.max(0, max));
}

export function coversArea<Id extends string>(volunteer: Coverage<Id>, area: RequestArea<Id>): boolean {
  return volunteer.districtIds.includes(area.districtId) || volunteer.upazilaIds.includes(area.upazilaId);
}
