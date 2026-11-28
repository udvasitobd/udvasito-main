/**
 * Matching v1 — specs §6.6, build prompt P1 item 9. `startRequest` runs right after `requests.create` and sends
 * wave 1: the nearest eligible donors of the exact group in the request's district (`rules/ranking.ts`), each with a
 * `responses` row (`notified`) and an NTF-01 alert. All jobs re-check state first, so a retry does nothing twice.
 *
 * `volunteerHotline` runs S-13 seconds after publish: if no donor has said yes, the requester's screen shows the
 * helpline (`fallbackShown`). On-duty volunteers in that step, NTF-03/05/06 (P3); waves 2–3, compatible groups and
 * escalation (P2).
 */
import { v } from 'convex/values';

import { internal } from './_generated/api';
import type { Doc, Id } from './_generated/dataModel';
import { internalMutation, type MutationCtx } from './_generated/server';
import { donorAlertText } from './_lib/alertText';
import { isLiveNow } from './_lib/donors';
import { logEvent } from './_lib/events';
import { sendAlert } from './_lib/push';
import { requestPlaceNames } from './_lib/requestPlace';
import { getSettings } from './_lib/settings';
import { groupsFor } from './rules/compatibility';
import { rankCandidates, type Candidate } from './rules/ranking';
import type { Settings } from './rules/settings';
import { DAY_MS, dhakaDayStart } from './rules/time';
import { nextWaveSize } from './rules/waves';

type Point = { lat: number; lng: number };

/** Request alerts a donor received (NTF-01 wave alerts, NTF-02 volunteer asks) — what S-20 and the load spread count. */
const ALERT_TEMPLATES = new Set(['NTF-01', 'NTF-02']);

/** Alerts since 00:00 today (Dhaka) and in the last 7 days (by_recipient + `_creationTime`). */
async function recentAlerts(ctx: MutationCtx, recipientId: Id<'profiles'>, now: number) {
  const rows = await ctx.db
    .query('notifications')
    .withIndex('by_recipient', (q) => q.eq('recipientId', recipientId).gt('_creationTime', now - 7 * DAY_MS))
    .collect();
  const alerts = rows.filter((n) => ALERT_TEMPLATES.has(n.template));
  const today = dhakaDayStart(now);
  return { alertsToday: alerts.filter((n) => n._creationTime >= today).length, alertsLast7Days: alerts.length };
}

/** Either of the two blocked the other (blocks by_pair, both ways). */
async function blockedEitherWay(ctx: MutationCtx, a: Id<'profiles'>, b: Id<'profiles'>): Promise<boolean> {
  for (const [blockerId, blockedId] of [
    [a, b],
    [b, a],
  ] as const) {
    const row = await ctx.db
      .query('blocks')
      .withIndex('by_pair', (q) => q.eq('blockerId', blockerId).eq('blockedId', blockedId))
      .first();
    if (row) return true;
  }
  return false;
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
        blocked: worthChecking && (await blockedEitherWay(ctx, donor.profileId, request.requesterId)),
        ...alerts,
        alertCapPerDay: donor.alertCapPerDay,
        quietStart: donor.quietStart,
        quietEnd: donor.quietEnd,
        urgentOverride: donor.urgentOverride,
        verifiedRequestsOnly: donor.verifiedRequestsOnly,
        noShowAt: donor.noShowAt,
      });
    }
  }
  return { candidates, rows, places };
}

/**
 * Sends wave `wave` unless it was already sent (idempotent). Returns how many donors were eligible before the wave
 * size cut, and how many were alerted.
 */
async function runWave(
  ctx: MutationCtx,
  request: Doc<'requests'>,
  wave: number,
  settings: Settings,
  now: number,
): Promise<{ eligible: number; sent: number }> {
  const bloodGroup = request.bloodGroup;
  if (request.status !== 'live' || request.wave >= wave || bloodGroup === 'not_sure') return { eligible: 0, sent: 0 };
  const earlier = await ctx.db
    .query('responses')
    .withIndex('by_request_donor', (q) => q.eq('requestId', request._id))
    .collect();
  const openedUnanswered = earlier.filter((r) => r.state === 'opened').length;
  const alreadyNotified = new Set<string>(earlier.map((r) => r.donorProfileId));
  const { candidates, rows, places } = await loadCandidates(ctx, request, settings, false, alreadyNotified, now);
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
    { finalWave: false, alreadyNotified },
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

  await ctx.db.patch(request._id, { wave });
  await logEvent(ctx, {
    name: 'wave_sent',
    isDemo: request.isDemo,
    requestId: request._id,
    props: { n: wave, size: chosen.length },
  });
  return { eligible: ranked.length, sent: chosen.length };
}

/** After publish: wave 1 now, and `zeroEligibleAtPublish` when no donor at all matches (SCR-M03 "no donors yet"). */
export const startRequest = internalMutation({
  args: { requestId: v.id('requests') },
  handler: async (ctx, { requestId }) => {
    const request = await ctx.db.get(requestId);
    if (!request || request.status !== 'live' || request.wave > 0) return null;
    const settings = await getSettings(ctx);
    // "Not sure" requests alert no donor (PRD §5.2); the helpline path handles them.
    const { eligible } = await runWave(ctx, request, 1, settings, Date.now());
    if (eligible === 0 && !request.zeroEligibleAtPublish)
      await ctx.db.patch(requestId, { zeroEligibleAtPublish: true });
    await ctx.scheduler.runAfter(settings.volunteerHotlineDelaySec * 1000, internal.matching.volunteerHotline, {
      requestId,
    });
    return null;
  },
});

/**
 * S-13 after publish (specs §6.6): no donor has said yes and the request is still live → the requester sees a way to
 * reach a person now. Nobody can be on duty before volunteers exist (P3, F-702), so in P1 this is always the helpline
 * (`fallbackShown`); the number itself is fetched only when tapped (D-R3).
 */
export const volunteerHotline = internalMutation({
  args: { requestId: v.id('requests') },
  handler: async (ctx, { requestId }) => {
    const request = await ctx.db.get(requestId);
    if (!request || request.status !== 'live' || request.fallbackShown) return null;
    const responses = await ctx.db
      .query('responses')
      .withIndex('by_request_state', (q) => q.eq('requestId', requestId))
      .collect();
    if (responses.some((r) => r.acceptedAt !== undefined)) return null;
    await ctx.db.patch(requestId, { fallbackShown: true });
    return null;
  },
});
