/**
 * Volunteer duty (specs §6.4, §6.6, PRD §3.2): which areas a volunteer covers. Pure, so unit-tested; Convex code in
 * `convex/_lib/volunteers.ts` loads the rows and asks these questions.
 */

export type Coverage<Id extends string = string> = { upazilaIds: readonly Id[]; districtIds: readonly Id[] };
export type RequestArea<Id extends string = string> = { upazilaId: Id; districtId: Id };

/** A request is in a volunteer's areas when its thana is ticked or its whole district is (NTF-03, the hotline). */
export function coversArea<Id extends string>(volunteer: Coverage<Id>, area: RequestArea<Id>): boolean {
  return volunteer.districtIds.includes(area.districtId) || volunteer.upazilaIds.includes(area.upazilaId);
}
