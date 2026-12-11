/**
 * The map view (F-409, US-R18 / US-D17, Q-096; SCR-M11, SCR-D08), while `features.mapView` is on.
 *
 * - The requester sees the place, how many donors could give today per thana (a number, never a person; none below
 *   S-41), and the donors who said yes by first name on their thana — what the contact card already shows — or at
 *   their latest position during a trip they share.
 * - A donor sees the place. Where the donor is stays on their phone (`trips.ts` is the one exception, by consent).
 *
 * Never a phone number, and never a place for anybody finer than their thana outside a shared trip.
 */
import { v } from 'convex/values';

import type { Doc, Id } from './_generated/dataModel';
import type { QueryCtx } from './_generated/server';
import { roundKm } from './_lib/alertText';
import { donorQuery, memberQuery, type Caller } from './_lib/auth';
import { blockedEitherWay } from './_lib/blocks';
import { isLiveNow } from './_lib/donors';
import { followMerges } from './_lib/duplicates';
import { appError } from './_lib/errors';
import { heldByVolunteer } from './_lib/requestFacts';
import { requestPoint, type Named } from './_lib/requestPlace';
import { getSettings } from './_lib/settings';
import { activeTrip, tripAllowed } from './_lib/trips';
import { isOwnVerifiedPhone } from './_lib/visibility';
import { ownRequest } from './requests';
import { myResponse, visibleRequest } from './responses';
import type { BloodGroup } from './rules/compatibility';
import { mapGroups, readyByPlace, shownCount } from './rules/map';
import { distanceKm } from './rules/places';
import { fitsRequest, verifiedOnlyApplies, type Fitting } from './rules/ranking';
import type { Settings } from './rules/settings';
import { agreedToTrips } from './trips';

type Point = { lat: number; lng: number };

/** The caller's own request while the map is on, else not found; null once it is closed (nothing to show any more). */
async function mapRequest(ctx: QueryCtx, requestId: Id<'requests'>, caller: Caller, settings: Settings) {
  if (!settings.features.mapView) throw appError('ERR_NOT_FOUND');
  const request = await ownRequest(ctx, requestId, caller);
  return request.status === 'closed' ? null : request;
}

/**
 * The donors of the request's group in its district who could give today (by_match index) and have not answered this
 * request yet. Blocks are read only for donors who fit in every other way.
 */
async function fittingDonors(
  ctx: QueryCtx,
  request: Doc<'requests'>,
  settings: Settings,
  now: number,
): Promise<{ donors: Fitting[]; centres: Map<string, Doc<'places'>> }> {
  const donors: Fitting[] = [];
  const centres = new Map<string, Doc<'places'>>();
  const groups = mapGroups(request.bloodGroup, request.component) as BloodGroup[];
  const allowed = new Set<string>(groups);
  const match = { ...request, verified: request.verifiedBadge };
  // A volunteer's post (Q-080): the person whose verified number is on it is the family, as in matching.
  const family = heldByVolunteer(request) ? request.contactPhone : undefined;
  const responses = await ctx.db
    .query('responses')
    .withIndex('by_request_state', (q) => q.eq('requestId', request._id))
    .collect();
  const answered = new Set(
    responses.filter((r) => r.state !== 'notified' && r.state !== 'opened').map((r) => r.donorProfileId),
  );
  for (const bloodGroup of groups) {
    const rows = await ctx.db
      .query('donorProfiles')
      .withIndex('by_match', (q) =>
        q
          .eq('isDemo', request.isDemo)
          .eq('live', true)
          .eq('bloodGroup', bloodGroup)
          .eq('districtId', request.districtId),
      )
      .collect();
    for (const row of rows) {
      if (answered.has(row._id)) continue;
      const profile = await ctx.db.get(row.profileId);
      if (!profile) continue;
      const donor: Fitting = {
        ...row,
        live: isLiveNow(profile, row, now, settings),
        dateOfBirth: profile.dateOfBirth,
        verifiedRequestsOnly: verifiedOnlyApplies(row.verifiedRequestsOnly, settings.features.slips),
        blocked: family !== undefined && isOwnVerifiedPhone(profile, family),
      };
      if (!fitsRequest(donor, match, allowed, settings, now)) continue;
      if (await blockedEitherWay(ctx, row.profileId, request.requesterId)) continue;
      donors.push(donor);
      if (!centres.has(row.upazilaId)) {
        const thana = await ctx.db.get(row.upazilaId);
        if (thana) centres.set(row.upazilaId, thana);
      }
    }
  }
  return { donors, centres };
}

const nameOf = (place: Doc<'places'>): Named => ({ en: place.nameEn, bn: place.nameBn });

/**
 * `maps.ready` — the place and the numbers per thana, nearest first; read when the screen opens, not live (the app
 * asks once, so a busy district does not re-count on every donor's change). Nobody is counted once the request is
 * covered, or while the blood group is "not sure".
 */
export const ready = memberQuery({
  args: { requestId: v.id('requests') },
  handler: async (ctx, { requestId }) => {
    const settings = await getSettings(ctx);
    const request = await mapRequest(ctx, requestId, ctx.caller, settings);
    if (!request) return null;
    const place = await requestPoint(ctx, request);
    const searching = request.status === 'live' && ctx.caller.profile.status === 'active';
    const now = Date.now();
    const { donors, centres } = searching
      ? await fittingDonors(ctx, request, settings, now)
      : { donors: [], centres: new Map<string, Doc<'places'>>() };
    const areas = readyByPlace(
      donors,
      { ...request, verified: request.verifiedBadge, point: place },
      centres,
      settings,
      now,
    ).flatMap(({ placeId, km, count }) => {
      const thana = centres.get(placeId);
      if (!thana) return [];
      const { lat, lng } = thana;
      return [
        { placeId: thana._id, name: nameOf(thana), lat, lng, km: roundKm(km), count: shownCount(count, settings) },
      ];
    });
    return {
      place,
      searching,
      areas,
      /** An area with `count: null` has fewer ready donors than this (S-41). */
      fewerThan: settings.mapCountMin,
      notSure: request.bloodGroup === 'not_sure',
      practice: request.isDemo,
    };
  },
});

/** A shared trip as the family sees it: waiting for the first position, or the latest one and its distance. */
function tripView(trip: Doc<'trips'>, hospital: Point | null) {
  const { lat, lng, positionAt } = trip;
  if (lat === undefined || lng === undefined || positionAt === undefined) return { position: null };
  return { position: { lat, lng, at: positionAt, km: hospital ? roundKm(distanceKm({ lat, lng }, hospital)) : null } };
}

/**
 * `maps.donors` — the donors who said yes, live: first name and thana, as on the contact card; during a shared trip
 * their latest position. No position while contact details are paused, when either account is not active, or while
 * `features.liveTrip` is off.
 */
export const donors = memberQuery({
  args: { requestId: v.id('requests') },
  handler: async (ctx, { requestId }) => {
    const settings = await getSettings(ctx);
    const request = await mapRequest(ctx, requestId, ctx.caller, settings);
    if (!request) return null;
    const now = Date.now();
    const place = await requestPoint(ctx, request);
    const hospital = place.kind === 'hospital' ? place : null;
    const tripsShown = settings.features.liveTrip && ctx.caller.profile.status === 'active';
    const confirmed = await ctx.db
      .query('responses')
      .withIndex('by_request_state', (q) => q.eq('requestId', request._id).eq('state', 'confirmed'))
      .collect();
    const list = [];
    for (const response of confirmed.sort((a, b) => (a.confirmedAt ?? 0) - (b.confirmedAt ?? 0))) {
      const [donor, profile] = await Promise.all([ctx.db.get(response.donorProfileId), ctx.db.get(response.donorId)]);
      const thana = donor ? await ctx.db.get(donor.upazilaId) : null;
      if (!profile || !thana) continue;
      const mayShow = tripsShown && profile.status === 'active';
      const trip = mayShow ? await activeTrip(ctx, request, response, now) : null;
      list.push({
        responseId: response._id,
        firstName: profile.firstName,
        area: { name: nameOf(thana), lat: thana.lat, lng: thana.lng },
        trip: trip ? tripView(trip, hospital) : null,
        arrivedAt: mayShow ? (response.arrivedAt ?? null) : null,
      });
    }
    return list;
  },
});

/**
 * `maps.forDonor` (SCR-D08) — where to go, for a donor alerted about this request (null once it is closed), and
 * whether they may share their trip now (`share`, a confirmed donor while `features.liveTrip` is on). A request merged
 * into another shows the one the donor's answer moved to (Q-076). The trip's positions are not returned: the phone
 * knows where it is.
 */
export const forDonor = donorQuery({
  args: { requestId: v.id('requests') },
  handler: async (ctx, { requestId }) => {
    const settings = await getSettings(ctx);
    if (!settings.features.mapView) throw appError('ERR_NOT_FOUND');
    const { profile } = ctx.caller;
    const posted = await ctx.db.get(requestId);
    const current = (posted && (await followMerges(ctx, posted)))?._id ?? requestId;
    const response = await myResponse(ctx, current, ctx.donor._id);
    const request = await visibleRequest(ctx, current, profile.isDemo);
    if (request.status === 'closed') return null;
    const [place, home] = await Promise.all([requestPoint(ctx, request), ctx.db.get(ctx.donor.upazilaId)]);
    const mayShare = settings.features.liveTrip && profile.status === 'active' && tripAllowed(request, response);
    const trip = mayShare ? await activeTrip(ctx, request, response, Date.now()) : null;
    return {
      requestId: request._id,
      place,
      /** As on the alert (SCR-D04): from the donor's thana to the place. */
      km: home ? roundKm(distanceKm(home, { lat: request.approxLat, lng: request.approxLng })) : null,
      confirmed: response.state === 'confirmed',
      trip: trip ? { tripId: trip._id, endsAt: trip.endsAt } : null,
      /** Their last trip ended near the hospital (S-40). */
      arrived: response.arrivedAt !== undefined,
      share: mayShare
        ? {
            consented: await agreedToTrips(ctx, profile, settings),
            maxMinutes: settings.tripMaxMinutes,
            updateSec: settings.tripUpdateSec,
            tripArriveMeters: settings.tripArriveMeters,
            tripStartHideMeters: settings.tripStartHideMeters,
          }
        : null,
      practice: request.isDemo,
    };
  },
});
