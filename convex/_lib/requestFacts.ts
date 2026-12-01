/**
 * Facts about a request that more than one screen shows: its basics and search progress (SCR-M03, SCR-V03), when the
 * current search began, and the requester's track record (SCR-D04).
 */
import type { Doc } from '../_generated/dataModel';
import type { QueryCtx } from '../_generated/server';
import type { Named } from './requestPlace';

/** Posted by a volunteer from a family's public post (SCR-V05, Q-080): the label shows on every view, also after a takeover. */
export const volunteerPosted = (request: Doc<'requests'>): boolean => request.source === 'volunteer_paste';

/**
 * A volunteer's post the family has not taken over yet (Q-080): the requester is the volunteer, the number is the
 * family's — so no view shows the volunteer's name or track record next to that number.
 */
export const heldByVolunteer = (request: Doc<'requests'>): boolean =>
  volunteerPosted(request) && request.requesterId === request.createdByVolunteerId;

/** When the current search began: publish, or the last reopen (Q-037). */
export const searchStart = (request: Doc<'requests'>): number => request.liveSince ?? request._creationTime;

/** The request card on SCR-M03 and SCR-V03: what is needed, where, by when, badges, patient details. Never a phone. */
export function requestBasics(request: Doc<'requests'>, names: { place: Named; area: Named }) {
  return {
    requestId: request._id,
    status: request.status,
    closeReason: request.closeReason ?? null,
    bloodGroup: request.bloodGroup,
    component: request.component,
    isDengue: request.isDengue,
    unitsNeeded: request.unitsNeeded,
    unitsConfirmed: request.unitsConfirmed,
    neededBy: request.neededBy,
    createdAt: request._creationTime,
    verified: request.verifiedBadge,
    phoneVerified: request.contactPhoneVerified,
    volunteerPosted: volunteerPosted(request),
    place: names.place,
    area: names.area,
    patientName: request.patientName ?? null,
    ward: request.ward ?? null,
    note: request.note ?? null,
  };
}

/** SCR-M03's search progress: everyone alerted, who saw it, who said yes, who holds a slot. */
export function progressOf(responses: Doc<'responses'>[]) {
  return {
    notified: responses.length,
    opened: responses.filter((r) => r.openedAt !== undefined || r.state !== 'notified').length,
    accepted: responses.filter((r) => r.acceptedAt !== undefined).length,
    confirmed: responses.filter((r) => r.state === 'confirmed').length,
  };
}

/** `alert.trackRecord`: member since, requests posted, donations confirmed by either side. */
export async function trackRecord(ctx: QueryCtx, requester: Doc<'profiles'>) {
  let requests = 0;
  let donations = 0;
  for (const status of ['live', 'covered', 'closed'] as const) {
    const posted = await ctx.db
      .query('requests')
      .withIndex('by_requester_status', (q) => q.eq('requesterId', requester._id).eq('status', status))
      .collect();
    requests += posted.length;
    for (const request of posted) {
      const confirmed = await ctx.db
        .query('responses')
        .withIndex('by_request_state', (q) => q.eq('requestId', request._id).eq('state', 'confirmed'))
        .collect();
      donations += confirmed.filter((r) => r.outcomeDonor === 'donated' || r.outcomeRequester === 'donated').length;
    }
  }
  return { memberSince: requester._creationTime, requests, donations };
}
