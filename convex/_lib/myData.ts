/**
 * SCR-M07 reads (F-603, story D07, Q-049): "Who has my number" and the "Download my data" file. Both hold the
 * caller's own data only — never another person's number, full name or id.
 */
import type { Doc, Id } from '../_generated/dataModel';
import type { QueryCtx } from '../_generated/server';
import { viewerRoleOf, type ViewerRole } from '../rules/myData';
import { requestPlaceNames, type Named } from './requestPlace';
import { ownPhone, ownRequestPhone } from './visibility';

/** Rows shown under "Who has my number", newest first. */
export const WHO_HAS_MY_NUMBER_MAX = 100;

export type NumberHolder = {
  revealId: Id<'contactReveals'>;
  /** The request it was shared for; null for an admin's look-up outside a request. */
  requestDate: number | null;
  hospitalName: Named | null;
  viewerFirstName: string | null;
  viewerRole: ViewerRole;
  until: number;
};

export async function numberHolders(ctx: QueryCtx, profile: Doc<'profiles'>): Promise<NumberHolder[]> {
  const reveals = await ctx.db
    .query('contactReveals')
    .withIndex('by_subject', (q) => q.eq('subjectId', profile._id))
    .order('desc')
    .take(WHO_HAS_MY_NUMBER_MAX);
  const rows: NumberHolder[] = [];
  for (const reveal of reveals) {
    if (reveal.isDemo !== profile.isDemo) continue;
    const [viewer, request] = await Promise.all([
      ctx.db.get(reveal.viewerId),
      reveal.requestId ? ctx.db.get(reveal.requestId) : null,
    ]);
    rows.push({
      revealId: reveal._id,
      requestDate: request ? request._creationTime : null,
      hospitalName: request ? (await requestPlaceNames(ctx, request)).place : null,
      viewerFirstName: viewer?.firstName ?? null,
      viewerRole: viewerRoleOf(reveal.reason, reveal.subjectRole),
      until: reveal.expiresAt,
    });
  }
  return rows;
}

const iso = (ms: number | undefined): string | null => (ms === undefined ? null : new Date(ms).toISOString());

async function placeName(ctx: QueryCtx, id: Id<'places'>): Promise<Named> {
  const place = await ctx.db.get(id);
  return { en: place?.nameEn ?? '', bn: place?.nameBn ?? '' };
}

/**
 * The "Download my data" file (specs SCR-M07): profile, donor profile, volunteer application, my requests, my
 * responses, consents. A whitelist — fields are copied one by one, so a new column never leaks into it unseen; other
 * people appear only as the hospital or area of a request.
 */
export async function myDataFile(ctx: QueryCtx, profile: Doc<'profiles'>, now: number) {
  const donor = await ctx.db
    .query('donorProfiles')
    .withIndex('by_profile', (q) => q.eq('profileId', profile._id))
    .unique();
  const volunteer = await ctx.db
    .query('volunteerProfiles')
    .withIndex('by_profile', (q) => q.eq('profileId', profile._id))
    .unique();
  const requests = await ctx.db
    .query('requests')
    .withIndex('by_requester_status', (q) => q.eq('requesterId', profile._id))
    .collect();
  const responses = await ctx.db
    .query('responses')
    .withIndex('by_donor_state', (q) => q.eq('donorId', profile._id))
    .collect();
  const consents = await ctx.db
    .query('consents')
    .withIndex('by_profile_kind', (q) => q.eq('profileId', profile._id))
    .collect();

  const trips = await ctx.db
    .query('trips')
    .withIndex('by_donor', (q) => q.eq('donorId', profile._id))
    .collect();

  return {
    format: 'udvasito-my-data/1',
    createdAt: iso(now),
    profile: {
      name: profile.name,
      firstName: profile.firstName,
      dateOfBirth: profile.dateOfBirth,
      phone: ownPhone(profile),
      phoneVerified: profile.phoneVerified,
      phoneVerifiedAt: iso(profile.phoneVerifiedAt),
      phoneVerifiedVia: profile.phoneVerifiedVia ?? null,
      language: profile.language,
      role: profile.role,
      status: profile.status,
      deletionRequestedAt: iso(profile.deletionRequestedAt),
      consentVersion: profile.consentVersion,
      campaignCode: profile.campaignCode ?? null,
      joinedAt: iso(profile._creationTime),
      lastActiveAt: iso(profile.lastActiveAt),
      practiceArea: profile.isDemo,
    },
    donorProfile: donor
      ? {
          bloodGroup: donor.bloodGroup,
          gender: donor.gender,
          division: await placeName(ctx, donor.divisionId),
          district: await placeName(ctx, donor.districtId),
          thana: await placeName(ctx, donor.upazilaId),
          areaText: donor.areaText ?? null,
          institution: donor.institution ?? null,
          travelRange: donor.travelRange,
          neverDonated: donor.neverDonated,
          lastDonationDate: donor.lastDonationDate ?? null,
          lastDonationType: donor.lastDonationType ?? null,
          plateletOptIn: donor.plateletOptIn,
          availability: donor.availability,
          pausedUntil: iso(donor.pausedUntil),
          eligibleFrom: iso(donor.eligibleFrom),
          eligibleFromPlatelets: iso(donor.eligibleFromPlatelets),
          callMode: donor.callMode,
          volunteersMayCall: donor.volunteersMayCall,
          verifiedRequestsOnly: donor.verifiedRequestsOnly,
          alertCapPerDay: donor.alertCapPerDay,
          quietHours: { start: donor.quietStart, end: donor.quietEnd },
          urgentOverride: donor.urgentOverride,
          hidden: donor.hidden,
          healthConsentVersion: donor.healthConsentVersion,
          noShows: donor.noShowAt.map((at) => iso(at)),
          createdAt: iso(donor._creationTime),
        }
      : null,
    volunteerApplication: volunteer
      ? {
          status: volunteer.status,
          thanas: await Promise.all(volunteer.upazilaIds.map((id) => placeName(ctx, id))),
          districts: await Promise.all(volunteer.districtIds.map((id) => placeName(ctx, id))),
          institution: volunteer.institution ?? null,
          motivation: volunteer.motivation,
          numberDisplayConsentAt: iso(volunteer.numberDisplayConsentAt),
          onDuty: volunteer.onDuty,
          reviewedAt: iso(volunteer.reviewedAt),
          reviewReason: volunteer.reviewReason ?? null,
          appliedAt: iso(volunteer._creationTime),
        }
      : null,
    requests: await Promise.all(
      requests.map(async (request) => {
        const names = await requestPlaceNames(ctx, request);
        return {
          createdAt: iso(request._creationTime),
          bloodGroup: request.bloodGroup,
          component: request.component,
          unitsNeeded: request.unitsNeeded,
          unitsConfirmed: request.unitsConfirmed,
          place: names.place,
          area: names.area,
          neededBy: iso(request.neededBy),
          urgency: request.urgency,
          patientName: request.patientName ?? null,
          ward: request.ward ?? null,
          note: request.note ?? null,
          contactPhone: ownRequestPhone(profile, request),
          status: request.status,
          closeReason: request.closeReason ?? null,
          closedAt: iso(request.closedAt),
          slipStatus: request.slipStatus,
          verifiedBadge: request.verifiedBadge,
          personalDataRemovedAt: iso(request.personalDataPurgedAt),
        };
      }),
    ),
    responses: await Promise.all(
      responses.map(async (response) => {
        const request = await ctx.db.get(response.requestId);
        return {
          request: request
            ? {
                createdAt: iso(request._creationTime),
                bloodGroup: request.bloodGroup,
                component: request.component,
                place: (await requestPlaceNames(ctx, request)).place,
              }
            : null,
          askedByVolunteer: response.viaVolunteerId !== undefined,
          state: response.state,
          notifiedAt: iso(response.notifiedAt),
          openedAt: iso(response.openedAt),
          acceptedAt: iso(response.acceptedAt),
          confirmedAt: iso(response.confirmedAt),
          declineReason: response.declineReason ?? null,
          callMode: response.callMode,
          stillComingAnswer: response.stillComingAnswer ?? null,
          outcome: response.outcomeDonor ?? null,
          donatedOn: response.donatedOn ?? null,
          arrivedAt: iso(response.arrivedAt),
        };
      }),
    ),
    // A trip they share right now (F-410): the latest position, gone when the trip ends.
    sharedTrips: trips.map((trip) => ({
      startedAt: iso(trip.startedAt),
      endsAt: iso(trip.endsAt),
      position: trip.lat !== undefined && trip.lng !== undefined ? { lat: trip.lat, lng: trip.lng } : null,
      positionAt: iso(trip.positionAt),
    })),
    consents: consents.map((consent) => ({
      kind: consent.kind,
      version: consent.version,
      language: consent.lang,
      acceptedAt: iso(consent.acceptedAt),
    })),
  };
}
