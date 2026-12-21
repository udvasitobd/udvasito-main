/**
 * Matching — specs §6.6, PRD §5.3–§5.4. `startRequest` runs right after `requests.create` and sends wave 1: the
 * best-ranked eligible donors (`rules/ranking.ts`), each with a `responses` row (`notified`) and an NTF-01 alert.
 * Each wave schedules the next one S-09 minutes later (`runWave`, waves 2…S-10; compatible groups only in the final
 * wave), and the final wave schedules `escalate`. All jobs re-check state first, so a retry does nothing twice.
 *
 * At publish, on-duty volunteers whose areas cover the request hear of it (NTF-03). `volunteerHotline` runs S-13
 * seconds after publish: if no donor has said yes, the requester sees up to S-14 of those volunteers' numbers
 * (least-busy rotation, NTF-05/06) — or the helpline when none is on duty (`fallbackShown`).
 */
import { v } from 'convex/values';

import { internal } from './_generated/api';
import type { Doc, Id } from './_generated/dataModel';
import { internalMutation, type MutationCtx } from './_generated/server';
import { activeAdmins } from './_lib/admins';
import { donorAlertText, newRequestText, noDonorYetText, numberSharedText, volunteerReadyText } from './_lib/alertText';
import { blockedEitherWay } from './_lib/blocks';
import { isLiveNow } from './_lib/donors';
import { logEvent } from './_lib/events';
import { sendAlert } from './_lib/push';
import { heldByVolunteer, searchStart } from './_lib/requestFacts';
import { requestPlaceNames } from './_lib/requestPlace';
import { getSettings } from './_lib/settings';
import { grantReveal, isOwnVerifiedPhone } from './_lib/visibility';
import { onDutyFor } from './_lib/volunteers';
import { groupsFor } from './rules/compatibility';
import { contactExpiry } from './rules/responses';
import { pickHotline } from './rules/duty';
import { LOAD_SPREAD_DAYS, rankCandidates, verifiedOnlyApplies, type Candidate } from './rules/ranking';
import type { Settings } from './rules/settings';
import { DAY_MS, dhakaDayStart } from './rules/time';
import { afterWave, escalationDueAt, isFinalWave, nextWaveSize } from './rules/waves';

type Point = { lat: number; lng: number };

const MINUTE_MS = 60 * 1000;

/** When the request's current search began: its publish, or its last reopen (Q-037). */

/** Request alerts a donor received (NTF-01 wave alerts, NTF-02 volunteer asks) — what S-20 and the load spread count. */
const ALERT_TEMPLATES = new Set(['NTF-01', 'NTF-02']);

/** Alerts since 00:00 today (Dhaka) and in the last `LOAD_SPREAD_DAYS` (by_recipient + `_creationTime`). */
export async function recentAlerts(ctx: MutationCtx, recipientId: Id<'profiles'>, now: number) {
  const rows = await ctx.db
    .query('notifications')
    .withIndex('by_recipient', (q) =>
      q.eq('recipientId', recipientId).gt('_creationTime', now - LOAD_SPREAD_DAYS * DAY_MS),
    )
    .collect();
  const alerts = rows.filter((n) => ALERT_TEMPLATES.has(n.template));
  const today = dhakaDayStart(now);
  return { alertsToday: alerts.filter((n) => n._creationTime >= today).length, alertsLast7Days: alerts.length };
}

/**
 * Every donor of the alert groups in the request's district, joined with their profile (by_match index). Alert counts
 * and blocks are read only for donors who pass the cheap checks — the others are left out by the ranking anyway —
 * so a wave stays well inside a mutation's read limits.
 */
async function loadCandidates(
  ctx: MutationCtx,
  request: Doc<'requests'>,
  settings: Settings,
  finalWave: boolean,
  alreadyNotified: ReadonlySet<string>,
  now: number,
) {
  const { exact, compatible } = groupsFor(request.bloodGroup, request.component, finalWave, settings);
  const candidates: Candidate[] = [];
  const rows = new Map<string, { donor: Doc<'donorProfiles'>; profile: Doc<'profiles'> }>();
  const places = new Map<string, Point>();
  // A volunteer's post (Q-080): until the family takes it over, the person whose verified number is on it is the
  // family — never alerted for their own request, like any requester.
  const family = heldByVolunteer(request) ? request.contactPhone : undefined;
  for (const group of [...exact, ...compatible]) {
    const donors = await ctx.db
      .query('donorProfiles')
      .withIndex('by_match', (q) =>
        q.eq('isDemo', request.isDemo).eq('live', true).eq('bloodGroup', group).eq('districtId', request.districtId),
      )
      .collect();
    for (const donor of donors) {
      const profile = await ctx.db.get(donor.profileId);
      if (!profile) continue;
      rows.set(donor._id, { donor, profile });
      if (!places.has(donor.upazilaId)) {
        const thana = await ctx.db.get(donor.upazilaId);
        if (thana) places.set(donor.upazilaId, { lat: thana.lat, lng: thana.lng });
      }
      // The stored flag can lag behind the rule (a new consent version changes no donor row), so the whole live
      // rule runs again for every candidate.
      const live = isLiveNow(profile, donor, now, settings);
      const worthChecking =
        live &&
        donor.availability === 'available' &&
        donor.profileId !== request.requesterId &&
        !(family !== undefined && isOwnVerifiedPhone(profile, family)) &&
        !alreadyNotified.has(donor._id);
      const alerts = worthChecking
        ? await recentAlerts(ctx, donor.profileId, now)
        : { alertsToday: 0, alertsLast7Days: 0 };
      candidates.push({
        donorProfileId: donor._id,
        profileId: donor.profileId,
        bloodGroup: donor.bloodGroup,
        gender: donor.gender,
        neverDonated: donor.neverDonated,
        ...(donor.lastDonationDate !== undefined ? { lastDonationDate: donor.lastDonationDate } : {}),
        ...(donor.lastDonationType !== undefined ? { lastDonationType: donor.lastDonationType } : {}),
        districtId: donor.districtId,
        upazilaId: donor.upazilaId,
        travelRange: donor.travelRange,
        availability: donor.availability,
        plateletOptIn: donor.plateletOptIn,
        live,
        isDemo: donor.isDemo,
        dateOfBirth: profile.dateOfBirth,
        lastActiveAt: profile.lastActiveAt,
        blocked:
          (family !== undefined && isOwnVerifiedPhone(profile, family)) ||
          (worthChecking && (await blockedEitherWay(ctx, donor.profileId, request.requesterId))),
        ...alerts,
        alertCapPerDay: donor.alertCapPerDay,
        quietStart: donor.quietStart,
        quietEnd: donor.quietEnd,
        urgentOverride: donor.urgentOverride,
        verifiedRequestsOnly: verifiedOnlyApplies(donor.verifiedRequestsOnly, settings.features.slips),
        noShowAt: donor.noShowAt,
      });
    }
  }
  return { candidates, rows, places };
}

/**
 * Sends wave `wave` unless it was already sent or the request is no longer live (covered requests send no waves —
 * PRD §5.6), then schedules what follows: the next wave one S-09 interval later (`nextWaveAt`), or after the final
 * wave (S-10) the escalation. Compatible groups join only in the final wave (S-11). Returns how many donors were
 * eligible before the wave size cut, and how many were alerted.
 */
async function sendWave(
  ctx: MutationCtx,
  request: Doc<'requests'>,
  wave: number,
  settings: Settings,
  now: number,
  backup = false,
): Promise<{ eligible: number; sent: number }> {
  const bloodGroup = request.bloodGroup;
  const searching = request.status === 'live' || (backup && request.status === 'covered');
  if (!searching || request.wave >= wave || wave > settings.waveCount || bloodGroup === 'not_sure')
    return { eligible: 0, sent: 0 };
  const finalWave = isFinalWave(wave, settings);
  const earlier = await ctx.db
    .query('responses')
    .withIndex('by_request_donor', (q) => q.eq('requestId', request._id))
    .collect();
  const openedUnanswered = earlier.filter((r) => r.state === 'opened').length;
  const alreadyNotified = new Set<string>(earlier.map((r) => r.donorProfileId));
  const { candidates, rows, places } = await loadCandidates(ctx, request, settings, finalWave, alreadyNotified, now);
  const thana = await ctx.db.get(request.upazilaId);
  const ranked = rankCandidates(
    candidates,
    {
      requesterId: request.requesterId,
      bloodGroup: request.bloodGroup,
      component: request.component,
      urgency: request.urgency,
      verified: request.verifiedBadge,
      districtId: request.districtId,
      upazilaId: request.upazilaId,
      neighbours: new Set<string>(thana?.neighbourIds ?? []),
      point: { lat: request.approxLat, lng: request.approxLng },
      isDemo: request.isDemo,
    },
    places,
    settings,
    now,
    { finalWave, alreadyNotified },
  );
  const chosen = ranked.slice(0, nextWaveSize(wave, openedUnanswered, settings));
  const { place } = chosen.length > 0 ? await requestPlaceNames(ctx, request) : { place: { en: '', bn: '' } };

  for (const donor of chosen) {
    const row = rows.get(donor.donorProfileId);
    if (!row) continue;
    const { profile } = row;
    await ctx.db.insert('responses', {
      requestId: request._id,
      donorProfileId: row.donor._id,
      donorId: profile._id,
      wave,
      state: 'notified',
      notifiedAt: now,
      callMode: row.donor.callMode,
      isDemo: request.isDemo,
    });
    const language = profile.language;
    const text = donorAlertText(
      {
        urgency: request.urgency,
        bloodGroup,
        component: request.component,
        place: place[language],
        units: request.unitsNeeded,
        neededBy: request.neededBy,
        km: donor.km,
      },
      language,
      now,
    );
    await sendAlert(ctx, {
      recipientId: profile._id,
      template: 'NTF-01',
      requestId: request._id,
      ...text,
      url: `/alerts/${request._id}`,
      androidChannel: 'blood-requests',
      isDemo: request.isDemo,
    });
  }

  const next = afterWave(wave, now, request.urgency, settings);
  if (next.kind === 'wave') {
    await ctx.scheduler.runAt(next.at, internal.matching.runWave, {
      requestId: request._id,
      wave: next.wave,
      at: next.at,
    });
    await ctx.db.patch(request._id, { wave, nextWaveAt: next.at });
  } else {
    await ctx.scheduler.runAt(next.at, internal.matching.escalate, {
      requestId: request._id,
      since: searchStart(request),
    });
    await ctx.db.patch(request._id, { wave, nextWaveAt: undefined });
  }
  await logEvent(ctx, {
    name: 'wave_sent',
    isDemo: request.isDemo,
    requestId: request._id,
    props: { n: wave, size: chosen.length },
  });
  return { eligible: ranked.length, sent: chosen.length };
}

/**
 * After publish (and after a reopen): wave 1 now, `zeroEligibleAtPublish` when no donor at all matches (SCR-M03 "no
 * donors yet"), and NTF-03 to the on-duty volunteers whose areas cover the request.
 */
export const startRequest = internalMutation({
  args: { requestId: v.id('requests') },
  handler: async (ctx, { requestId }) => {
    const request = await ctx.db.get(requestId);
    if (!request || request.status !== 'live' || request.wave > 0) return null;
    const settings = await getSettings(ctx);
    const now = Date.now();
    const { eligible } = await sendWave(ctx, request, 1, settings, now);
    if (eligible === 0 && !request.zeroEligibleAtPublish)
      await ctx.db.patch(requestId, { zeroEligibleAtPublish: true });
    await alertOnDutyVolunteers(ctx, request, now);
    // "Not sure" requests alert no donor (PRD §5.2): the helpline path and, when the final wave would have ended,
    // the escalation handle them.
    if (request.bloodGroup === 'not_sure')
      await ctx.scheduler.runAt(escalationDueAt(now, request.urgency, settings), internal.matching.escalate, {
        requestId,
        since: searchStart(request),
      });
    await ctx.scheduler.runAfter(settings.volunteerHotlineDelaySec * 1000, internal.matching.volunteerHotline, {
      requestId,
      since: searchStart(request),
    });
    return null;
  },
});

/** NTF-03 (specs §6.6 `startRequest`): one alert per on-duty volunteer covering the request, in their language. */
async function alertOnDutyVolunteers(ctx: MutationCtx, request: Doc<'requests'>, now: number): Promise<void> {
  const volunteers = await onDutyFor(ctx, request);
  if (volunteers.length === 0) return;
  const { place, area } = await requestPlaceNames(ctx, request);
  for (const { profile } of volunteers) {
    await sendAlert(ctx, {
      recipientId: profile._id,
      template: 'NTF-03',
      requestId: request._id,
      ...newRequestText(
        {
          bloodGroup: request.bloodGroup,
          component: request.component,
          area: area[profile.language],
          place: place[profile.language],
          neededBy: request.neededBy,
        },
        profile.language,
        now,
      ),
      url: `/volunteer/request/${request._id}`,
      androidChannel: 'blood-requests',
      isDemo: request.isDemo,
    });
  }
}

/**
 * S-13 after publish (specs §6.6, V09): no donor has said yes and the request is still live → the requester gets a
 * person now. Up to S-14 on-duty volunteers covering the area (least-busy rotation, `rules/duty.ts`) — their numbers
 * are granted to the requester (`contactReveals` volunteer_hotline + audit), each volunteer hears it (NTF-05) and so
 * does the requester (NTF-06). Nobody on duty (or the family cannot be shown numbers now) → the helpline
 * (`fallbackShown`; its number is fetched only when tapped, D-R3). Runs once per search: a reopen starts a new one,
 * and a job planned for the search before (`since`) does nothing — the new search waits its own S-13.
 */
export const volunteerHotline = internalMutation({
  args: { requestId: v.id('requests'), since: v.optional(v.number()) },
  handler: async (ctx, { requestId, since }) => {
    const request = await ctx.db.get(requestId);
    if (!request || request.status !== 'live' || request.fallbackShown || request.volunteerShownIds.length > 0)
      return null;
    if (since !== undefined && since !== searchStart(request)) return null;
    const responses = await ctx.db
      .query('responses')
      .withIndex('by_request_state', (q) => q.eq('requestId', requestId))
      .collect();
    if (responses.some((r) => r.acceptedAt !== undefined)) return null;

    const requester = await ctx.db.get(request.requesterId);
    const canShow = requester !== null && requester.status === 'active' && !request.revealsFrozen;
    const onDuty = canShow ? await onDutyFor(ctx, request) : [];
    if (!requester || onDuty.length === 0) {
      await ctx.db.patch(requestId, { fallbackShown: true });
      return null;
    }

    const settings = await getSettings(ctx);
    const now = Date.now();
    const chosen = pickHotline(
      onDuty.map((d) => ({
        ...d,
        lastShownAt: d.volunteer.lastShownAt ?? null,
        activeClaims: d.volunteer.activeClaims,
      })),
      settings.maxVolunteersShown,
    );
    const expiresAt = contactExpiry(request, now, settings);
    const { place, area } = await requestPlaceNames(ctx, request);
    for (const { volunteer, profile } of chosen) {
      await grantReveal(ctx, {
        viewer: requester,
        subject: profile,
        subjectRole: 'volunteer',
        requestId,
        reason: 'volunteer_hotline',
        expiresAt,
      });
      await ctx.db.patch(volunteer._id, { lastShownAt: now });
      await sendAlert(ctx, {
        recipientId: profile._id,
        template: 'NTF-05',
        requestId,
        ...numberSharedText(request.bloodGroup, place[profile.language] || area[profile.language], profile.language),
        url: `/volunteer/request/${requestId}`,
        androidChannel: 'blood-requests',
        isDemo: request.isDemo,
      });
    }
    await ctx.db.patch(requestId, { volunteerShownIds: chosen.map((c) => c.volunteer._id), volunteerShownAt: now });
    await sendAlert(ctx, {
      recipientId: requester._id,
      template: 'NTF-06',
      requestId,
      ...volunteerReadyText(requester.language),
      url: `/request/${requestId}`,
      androidChannel: 'updates',
      isDemo: request.isDemo,
    });
    return null;
  },
});

/**
 * Wave 2…S-10, one S-09 interval after the one before (scheduled by `sendWave` with its time `at`), or at once when a
 * confirmed donor dropped out with nobody on standby, or more bags are needed (`_lib/slots.ts`). `backup`: a
 * confirmed donor stayed silent at "Still coming?", so a covered request searches too (Q-031). Re-checks everything
 * first; a planned wave that is no longer the next one (the request was closed and reopened since) does nothing.
 */
export const runWave = internalMutation({
  args: {
    requestId: v.id('requests'),
    wave: v.number(),
    backup: v.optional(v.boolean()),
    at: v.optional(v.number()),
  },
  handler: async (ctx, { requestId, wave, backup, at }) => {
    const request = await ctx.db.get(requestId);
    if (!request || (at !== undefined && request.nextWaveAt !== at)) return null;
    await sendWave(ctx, request, wave, await getSettings(ctx), Date.now(), backup === true);
    return null;
  },
});

/**
 * One S-09 interval after the final wave (specs §6.6, F-704): still live, no donor confirmed and no volunteer claim →
 * NTF-07 to every on-duty volunteer in the request's district (as their board) and the admins, each once and never the
 * requester (Q-047), and `escalatedAt`. Runs once. The alert opens the volunteer's request view (SCR-V03). `since`:
 * the search it was planned for — one planned before a close and reopen does nothing (Q-037). A claimed request is
 * skipped; releasing the claim plans it again (`escalateAfterRelease`).
 */
export const escalate = internalMutation({
  args: { requestId: v.id('requests'), since: v.optional(v.number()) },
  handler: async (ctx, { requestId, since }) => {
    const request = await ctx.db.get(requestId);
    if (!request || request.status !== 'live' || request.escalatedAt !== undefined) return null;
    if (since !== undefined && since !== searchStart(request)) return null;
    if (request.claimedByVolunteerId !== undefined) return null;
    // Only after the final wave (or with no waves at all, "Not sure"): one left from before a close and reopen waits.
    if (request.bloodGroup !== 'not_sure' && request.wave < (await getSettings(ctx)).waveCount) return null;
    const confirmed = await ctx.db
      .query('responses')
      .withIndex('by_request_state', (q) => q.eq('requestId', requestId).eq('state', 'confirmed'))
      .first();
    if (confirmed) return null;
    const now = Date.now();
    const minutes = Math.max(1, Math.round((now - searchStart(request)) / MINUTE_MS));
    const { place } = await requestPlaceNames(ctx, request);
    // Practice escalations reach practice people only (both lists are per world).
    const recipients = new Map<Id<'profiles'>, Doc<'profiles'>>();
    for (const { profile } of await onDutyFor(ctx, request, 'district')) recipients.set(profile._id, profile);
    for (const admin of await activeAdmins(ctx, request.isDemo))
      if (admin._id !== request.requesterId) recipients.set(admin._id, admin);
    for (const person of recipients.values()) {
      await sendAlert(ctx, {
        recipientId: person._id,
        template: 'NTF-07',
        requestId,
        ...noDonorYetText(request.bloodGroup, place[person.language], minutes, person.language),
        url: `/volunteer/request/${requestId}`,
        androidChannel: 'blood-requests',
        isDemo: request.isDemo,
      });
    }
    await ctx.db.patch(requestId, { escalatedAt: now });
    return null;
  },
});

/**
 * After a volunteer releases a claim (Q-047): `escalate` skipped the request while it was claimed, so it is planned
 * again for when it is due — now if that time has passed. `escalate` re-checks everything (final wave sent, no donor
 * confirmed, still unclaimed, not escalated yet), so a second plan does nothing twice.
 */
export async function escalateAfterRelease(ctx: MutationCtx, request: Doc<'requests'>): Promise<void> {
  if (request.status !== 'live' || request.escalatedAt !== undefined) return;
  const since = searchStart(request);
  const due = escalationDueAt(since, request.urgency, await getSettings(ctx));
  await ctx.scheduler.runAt(Math.max(Date.now(), due), internal.matching.escalate, { requestId: request._id, since });
}
