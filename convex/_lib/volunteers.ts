/** Volunteer profiles (specs §6.4, PRD §3.2): one row per person, `pending` → `approved` / `rejected` / `revoked`. */
import type { Doc, Id } from '../_generated/dataModel';
import type { MutationCtx, QueryCtx } from '../_generated/server';
import { coversArea } from '../rules/duty';
import { checkVolunteerAreas } from '../rules/validation';
import { hasRole, type Caller } from './auth';
import { blockedEitherWay } from './blocks';
import { appError, validationError } from './errors';

const AREAS_ERROR = { field: 'areas', messageKey: 'validation.VAL-16.areas' } as const;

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

/**
 * The areas sent by SCR-V01 / SCR-V02 (VAL-16): every id must be a district (the whole-district shortcut) or a
 * thana/upazila; a thana inside a chosen whole district adds nothing, so it is dropped.
 */
export async function checkAreaIds(
  ctx: QueryCtx,
  upazilaIds: readonly Id<'places'>[],
  districtIds: readonly Id<'places'>[],
): Promise<{ upazilaIds: Id<'places'>[]; districtIds: Id<'places'>[] }> {
  const checked = checkVolunteerAreas([...upazilaIds], [...districtIds]);
  if (!checked.ok) throw validationError(checked.error);
  const districts = await Promise.all(checked.value.districtIds.map((id) => ctx.db.get(id)));
  if (districts.some((place) => place?.level !== 'district')) throw validationError(AREAS_ERROR);
  const upazilas = await Promise.all(checked.value.upazilaIds.map((id) => ctx.db.get(id)));
  const wholeDistricts = new Set<Id<'places'>>(checked.value.districtIds);
  const kept: Id<'places'>[] = [];
  for (const place of upazilas) {
    if (place?.level !== 'upazila') throw validationError(AREAS_ERROR);
    if (place.parentId === undefined || !wholeDistricts.has(place.parentId)) kept.push(place._id);
  }
  return { upazilaIds: kept, districtIds: checked.value.districtIds };
}

export type OnDuty = { volunteer: Doc<'volunteerProfiles'>; profile: Doc<'profiles'> };

/**
 * Which on-duty volunteers a request reaches: `area` — the request's thana or whole district ticked (NTF-03, the
 * hotline); `district` — anywhere in the request's district, as their board (NTF-07 escalation, Q-047).
 */
export type DutyReach = 'area' | 'district';

/**
 * On-duty volunteers whose areas cover a request (NTF-03 at publish, the hotline): approved, on duty, in the same
 * world (practice or real), still a volunteer or admin, active, with a verified number; never the requester, never
 * someone the requester blocked or who blocked them (Q-044).
 */
export async function onDutyFor(
  ctx: QueryCtx,
  request: Pick<Doc<'requests'>, 'isDemo' | 'upazilaId' | 'districtId' | 'requesterId'>,
  reach: DutyReach = 'area',
): Promise<OnDuty[]> {
  const rows = await ctx.db
    .query('volunteerProfiles')
    .withIndex('by_duty', (q) => q.eq('isDemo', request.isDemo).eq('status', 'approved').eq('onDuty', true))
    .collect();
  const found: OnDuty[] = [];
  for (const volunteer of rows) {
    if (volunteer.profileId === request.requesterId) continue;
    const covers =
      reach === 'area'
        ? coversArea(volunteer, request)
        : (await boardDistricts(ctx, volunteer)).includes(request.districtId);
    if (!covers) continue;
    const profile = await ctx.db.get(volunteer.profileId);
    if (!profile || profile.status !== 'active' || !profile.phoneVerified || !hasRole(profile.role, 'volunteer'))
      continue;
    if (await blockedEitherWay(ctx, profile._id, request.requesterId)) continue;
    found.push({ volunteer, profile });
  }
  return found;
}

/** `activeClaims` (the hotline rotation's second key) moves with claims: +1 claim/reopen, −1 release/close; never < 0. */
export async function countClaim(
  ctx: MutationCtx,
  volunteerProfileId: Id<'volunteerProfiles'> | undefined,
  delta: 1 | -1,
): Promise<void> {
  if (volunteerProfileId === undefined) return;
  const volunteer = await ctx.db.get(volunteerProfileId);
  if (volunteer) await ctx.db.patch(volunteer._id, { activeClaims: Math.max(0, volunteer.activeClaims + delta) });
}

/** The districts a volunteer's board covers (F-703 "my district"): whole districts and each ticked thana's district. */
export async function boardDistricts(
  ctx: QueryCtx,
  volunteer: Pick<Doc<'volunteerProfiles'>, 'upazilaIds' | 'districtIds'>,
): Promise<Id<'places'>[]> {
  const districts = new Set<Id<'places'>>(volunteer.districtIds);
  for (const upazilaId of volunteer.upazilaIds) {
    const thana = await ctx.db.get(upazilaId);
    if (thana?.parentId) districts.add(thana.parentId);
  }
  return [...districts];
}

/**
 * A request a volunteer may work on (SCR-V03, opened from the board or NTF-07): in the caller's world, not hidden by
 * a moderator, in a district their board covers — any district for an admin. Others are simply not found.
 * `volunteer`: the caller's approved volunteer row (null for an admin who never applied).
 */
export async function caseRequest(ctx: QueryCtx, requestId: Id<'requests'>, caller: Caller) {
  const request = await ctx.db.get(requestId);
  if (!request || request.isDemo !== caller.isDemo || request.hiddenByModerator) throw appError('ERR_NOT_FOUND');
  const own = await volunteerProfileOf(ctx, caller.profile._id);
  const volunteer = own?.status === 'approved' ? own : null;
  if (hasRole(caller.role, 'admin')) return { request, volunteer };
  if (!volunteer) throw appError('ERR_FORBIDDEN');
  if (!(await boardDistricts(ctx, volunteer)).includes(request.districtId)) throw appError('ERR_NOT_FOUND');
  return { request, volunteer };
}
