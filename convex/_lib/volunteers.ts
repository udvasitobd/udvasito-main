/** Volunteer profiles (specs §6.4, PRD §3.2): one row per person, `pending` → `approved` / `rejected` / `revoked`. */
import type { Doc, Id } from '../_generated/dataModel';
import type { QueryCtx } from '../_generated/server';

export async function volunteerProfileOf(
  ctx: QueryCtx,
  profileId: Id<'profiles'>,
): Promise<Doc<'volunteerProfiles'> | null> {
  return ctx.db
    .query('volunteerProfiles')
    .withIndex('by_profile', (q) => q.eq('profileId', profileId))
    .unique();
}

export type AreaPlace = {
  _id: Id<'places'>;
  level: 'district' | 'upazila';
  nameEn: string;
  nameBn: string;
  parentId: Id<'places'> | null;
};

/** The places a volunteer covers, for showing them (SCR-V01 again, SCR-V02 duty card, SCR-A04). */
export async function areaPlaces(
  ctx: QueryCtx,
  volunteer: Pick<Doc<'volunteerProfiles'>, 'upazilaIds' | 'districtIds'>,
): Promise<AreaPlace[]> {
  const places = await Promise.all([...volunteer.districtIds, ...volunteer.upazilaIds].map((id) => ctx.db.get(id)));
  return places.flatMap((place) =>
    place && (place.level === 'district' || place.level === 'upazila')
      ? [
          {
            _id: place._id,
            level: place.level,
            nameEn: place.nameEn,
            nameBn: place.nameBn,
            parentId: place.parentId ?? null,
          },
        ]
      : [],
  );
}
