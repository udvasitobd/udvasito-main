/** Names of the ticked places (and each thana's district), kept while other districts are shown. */
export type AreaNames = Record<string, { nameEn: string; nameBn: string; parentId: string | null }>;

/** Names for areas the server sent back (`getMine`), so the chips can show them before any district is opened. */
export function namesOf(
  areas: readonly { _id: string; nameEn: string; nameBn: string; parentId: string | null }[],
): AreaNames {
  return Object.fromEntries(areas.map((a) => [a._id, { nameEn: a.nameEn, nameBn: a.nameBn, parentId: a.parentId }]));
}
