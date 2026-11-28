/**
 * The on-duty hotline (story V09, F-702, specs §6.6 `volunteerHotline`, Q-045): S-13 after publish without a "yes",
 * the family sees up to S-14 on-duty volunteers' first names and numbers (least-busy rotation), each volunteer hears
 * it (NTF-05) and so does the family (NTF-06). Numbers show only while the request is open; nobody on duty → the
 * helpline. The tests run `startRequest` and `volunteerHotline` themselves (fake timers).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { api, internal } from './_generated/api';
import type { Id } from './_generated/dataModel';
import { readAppError } from './_lib/errors';
import {
  approvedVolunteer,
  donor,
  postRequest,
  pushesTo,
  setupMatching,
  signIn,
  withPushToken,
  type MatchPlaces,
  type T,
  type VolunteerOptions,
} from './test.setup';

const NOW = Date.UTC(2026, 10, 28, 4, 0); // 10:00 in Dhaka
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});
afterEach(() => {
  vi.useRealTimers();
});

const start = (t: T, requestId: Id<'requests'>) => t.mutation(internal.matching.startRequest, { requestId });
const hotline = (t: T, requestId: Id<'requests'>) => t.mutation(internal.matching.volunteerHotline, { requestId });
const request = (t: T, requestId: Id<'requests'>) => t.run((ctx) => ctx.db.get(requestId));
const reveals = (t: T, requestId: Id<'requests'>) =>
  t.run((ctx) =>
    ctx.db
      .query('contactReveals')
      .withIndex('by_request', (q) => q.eq('requestId', requestId))
      .collect(),
  );
/** Alerts sent with this template (NTF-xx); the rows keep no words. */
const sent = (t: T, template: string) =>
  t.run(async (ctx) => (await ctx.db.query('notifications').collect()).filter((n) => n.template === template));
const setSetting = (t: T, key: string, value: unknown) =>
  t.run(async (ctx) => {
    const row = await ctx.db
      .query('settings')
      .withIndex('by_key', (q) => q.eq('key', key))
      .unique();
    if (row) await ctx.db.patch(row._id, { value });
    else await ctx.db.insert('settings', { key, value });
  });

/** An approved volunteer covering Kotwali who went on duty an hour ago. */
const onDuty = (t: T, where: MatchPlaces, options: VolunteerOptions = {}) =>
  approvedVolunteer(t, where, {
    ...options,
    volunteer: { onDuty: true, onDutySince: NOW - HOUR, ...options.volunteer },
  });

/** Posts a request (Karim) and starts its search; the requester has a phone registered for NTF-06. */
async function posted(t: T, where: MatchPlaces, overrides: Record<string, unknown> = {}) {
  const { requestId, as } = await postRequest(t, where, overrides);
  const requesterId = (await request(t, requestId))!.requesterId;
  await withPushToken(t, requesterId);
  await start(t, requestId);
  return { requestId, owner: as, requesterId };
}

let taps = 0;
/** A signed-in donor in Kotwali; created before the request, wave 1 alerts them. */
async function signedInDonor(t: T, where: MatchPlaces) {
  taps += 1;
  const { as, userId } = await signIn(t, `hotline-donor${taps}@example.com`);
  await donor(t, where, { authUserId: userId });
  return as;
}
const acceptArgs = (requestId: Id<'requests'>) => ({
  requestId,
  clientId: `hotline-tap-${String((taps += 1)).padStart(4, '0')}`,
  selfCheck: true as const,
  callMode: 'mutual' as const,
});

describe('volunteerHotline: an on-duty volunteer for the family', () => {
  it('shows the name and number after S-13, tells both sides, and counts down until then', async () => {
    const { t, where } = await setupMatching();
    const vol = await onDuty(t, where);
    await withPushToken(t, vol.profileId);
    const { requestId, owner, requesterId } = await posted(t, where);

    const before = await owner.query(api.requests.getForOwner, { requestId });
    expect(before).toMatchObject({ volunteers: [], fallbackShown: false });
    // S-13 after the request went live (its creation time; a reopen sets `liveSince`).
    expect(before.volunteerAt).toBeCloseTo(NOW + 30_000, -1);
    expect(JSON.stringify(before)).not.toContain('+88019');

    await hotline(t, requestId);
    const view = await owner.query(api.requests.getForOwner, { requestId });
    expect(view.volunteers).toEqual([
      {
        profileId: vol.profileId,
        firstName: expect.stringMatching(/^Vol\d+$/),
        phone: expect.stringMatching(/^\+88019/),
      },
    ]);
    expect(view).toMatchObject({ volunteerAt: null, fallbackShown: false });

    // The reveal is written once with its audit entry; the volunteer moves to the back of the rotation.
    const rows = await reveals(t, requestId);
    expect(rows).toEqual([
      expect.objectContaining({
        viewerId: requesterId,
        subjectId: vol.profileId,
        subjectRole: 'volunteer',
        reason: 'volunteer_hotline',
      }),
    ]);
    const audit = await t.run((ctx) =>
      ctx.db
        .query('auditLog')
        .withIndex('by_action', (q) => q.eq('action', 'contact_revealed'))
        .collect(),
    );
    expect(audit.map((a) => [a.targetId, a.meta?.revealReason])).toEqual([[vol.profileId, 'volunteer_hotline']]);
    expect(JSON.stringify(audit)).not.toContain('+880');
    const shown = await request(t, requestId);
    expect(shown).toMatchObject({ volunteerShownIds: [vol.volunteerProfileId], fallbackShown: false });
    expect(shown!.volunteerShownAt).toBeCloseTo(NOW, -1);
    expect((await t.run((ctx) => ctx.db.get(vol.volunteerProfileId)))?.lastShownAt).toBe(shown!.volunteerShownAt);

    const toVolunteer = (await pushesTo(t, vol.profileId)).find(
      (p) => p.title !== 'New request in Kotwali: B+ Whole blood',
    );
    expect(toVolunteer).toMatchObject({
      title: 'Your number was shared with a family',
      body: 'B+ at Max Hospital, Mehedibag — they may call you.',
      channelId: 'blood-requests',
      data: { url: `/volunteer/request/${requestId}` },
    });
    const toFamily = (await pushesTo(t, requesterId)).filter((p) => p.title === 'A volunteer can help you now');
    expect(toFamily).toHaveLength(1);
    expect(toFamily[0]).toMatchObject({ body: 'Open UDVASITO to call them.', data: { url: `/request/${requestId}` } });

    // A second run (a retry) changes nothing.
    await hotline(t, requestId);
    expect(await reveals(t, requestId)).toHaveLength(1);
    expect((await sent(t, 'NTF-05')).map((n) => n.recipientId)).toEqual([vol.profileId]);
    expect(await sent(t, 'NTF-06')).toHaveLength(1);
  });

  it('writes NTF-05 in the volunteer’s language', async () => {
    const { t, where } = await setupMatching();
    const vol = await onDuty(t, where, { profile: { language: 'bn' } });
    await withPushToken(t, vol.profileId);
    const { requestId } = await posted(t, where, { bloodGroup: 'not_sure' });
    await hotline(t, requestId);
    const pushed = (await pushesTo(t, vol.profileId)).find((p) => p.title?.startsWith('আপনার নম্বর'));
    expect(pushed).toMatchObject({
      title: 'আপনার নম্বর একটি পরিবারকে দেওয়া হয়েছে',
      body: 'Max Hospital, Mehedibag-এ নিশ্চিত নই — তারা আপনাকে কল করতে পারেন।',
    });
  });

  it('least-busy rotation: never shown first, then fewest open cases; at most S-14', async () => {
    const { t, where } = await setupMatching();
    const shownBefore = await onDuty(t, where, { volunteer: { lastShownAt: NOW - HOUR } });
    const busy = await onDuty(t, where, { volunteer: { activeClaims: 2 } });
    const free = await onDuty(t, where);
    const { requestId, owner } = await posted(t, where);
    await hotline(t, requestId);
    const view = await owner.query(api.requests.getForOwner, { requestId });
    expect(view.volunteers.map((v) => v.profileId)).toEqual([free.profileId, busy.profileId]);
    expect((await t.run((ctx) => ctx.db.get(shownBefore.volunteerProfileId)))?.lastShownAt).toBe(NOW - HOUR);

    await setSetting(t, 'maxVolunteersShown', 1);
    const next = await posted(t, where);
    await hotline(t, next.requestId);
    const nextView = await next.owner.query(api.requests.getForOwner, { requestId: next.requestId });
    // The two just shown are now the most recently shown, so the third one's turn has come.
    expect(nextView.volunteers.map((v) => v.profileId)).toEqual([shownBefore.profileId]);
  });

  it('nobody on duty for the area → the helpline, and no countdown before it', async () => {
    const { t, where } = await setupMatching();
    await approvedVolunteer(t, where); // off duty
    await onDuty(t, where, { volunteer: { upazilaIds: [where.panchlaish] } }); // another thana
    await onDuty(t, where, { profile: { isDemo: true }, volunteer: { isDemo: true } }); // practice area
    const { requestId, owner } = await posted(t, where);
    expect(await owner.query(api.requests.getForOwner, { requestId })).toMatchObject({ volunteerAt: null });
    await hotline(t, requestId);
    expect(await owner.query(api.requests.getForOwner, { requestId })).toMatchObject({
      volunteers: [],
      volunteerAt: null,
      fallbackShown: true,
    });
    expect(await reveals(t, requestId)).toEqual([]);
  });

  it('a donor already said yes → no volunteer, no helpline, no countdown', async () => {
    const { t, where } = await setupMatching();
    const nasrin = await signedInDonor(t, where);
    await onDuty(t, where);
    const { requestId, owner } = await posted(t, where, { unitsNeeded: 2 });
    await nasrin.mutation(api.responses.accept, acceptArgs(requestId));
    expect(await owner.query(api.requests.getForOwner, { requestId })).toMatchObject({ volunteerAt: null });
    await hotline(t, requestId);
    expect(await owner.query(api.requests.getForOwner, { requestId })).toMatchObject({
      volunteers: [],
      fallbackShown: false,
    });
    expect(await sent(t, 'NTF-05')).toEqual([]);
  });

  it('contact details paused on the request → the helpline instead of a volunteer', async () => {
    const { t, where } = await setupMatching();
    await onDuty(t, where);
    const { requestId, owner } = await posted(t, where);
    await t.run((ctx) => ctx.db.patch(requestId, { revealsFrozen: true }));
    await hotline(t, requestId);
    expect(await owner.query(api.requests.getForOwner, { requestId })).toMatchObject({
      volunteers: [],
      fallbackShown: true,
    });
    expect(await reveals(t, requestId)).toEqual([]);
    expect(await sent(t, 'NTF-05')).toEqual([]);
  });
});

describe('the volunteer’s number only while the request is open', () => {
  it('stops at close; a reopen starts a new round', async () => {
    const { t, where } = await setupMatching();
    const vol = await onDuty(t, where);
    const { requestId, owner } = await posted(t, where);
    await hotline(t, requestId);

    vi.setSystemTime(NOW + 5 * MINUTE);
    await owner.mutation(api.requests.close, { requestId, reason: 'not_needed' });
    expect(await owner.query(api.requests.getForOwner, { requestId })).toMatchObject({
      volunteers: [],
      fallbackShown: false,
    });
    expect((await reveals(t, requestId)).map((r) => r.expiresAt)).toEqual([NOW + 5 * MINUTE]);

    vi.setSystemTime(NOW + 10 * MINUTE);
    await owner.mutation(api.requests.reopen, { requestId });
    expect(await request(t, requestId)).toMatchObject({ volunteerShownIds: [] });
    await start(t, requestId);
    expect(await owner.query(api.requests.getForOwner, { requestId })).toMatchObject({
      volunteers: [],
      volunteerAt: NOW + 10 * MINUTE + 30_000,
    });
    await hotline(t, requestId);
    const view = await owner.query(api.requests.getForOwner, { requestId });
    expect(view.volunteers.map((v) => v.profileId)).toEqual([vol.profileId]);
    const [row] = await reveals(t, requestId);
    expect(row!.expiresAt).toBeGreaterThan(NOW + 10 * MINUTE);
  });

  it('a volunteer shown who can no longer be shown (revoked, blocked) → the helpline takes their place', async () => {
    const { t, where } = await setupMatching();
    const vol = await onDuty(t, where);
    const { requestId, owner, requesterId } = await posted(t, where);
    await hotline(t, requestId);
    await t.run((ctx) => ctx.db.insert('blocks', { blockerId: vol.profileId, blockedId: requesterId }));
    expect(await owner.query(api.requests.getForOwner, { requestId })).toMatchObject({
      volunteers: [],
      fallbackShown: true,
    });
  });

  it('the family and the volunteer shown can report each other; a volunteer not shown cannot', async () => {
    const { t, where } = await setupMatching();
    const vol = await onDuty(t, where);
    const stranger = await approvedVolunteer(t, where);
    const { requestId, owner, requesterId } = await posted(t, where);
    await hotline(t, requestId);

    await vol.as.mutation(api.reports.create, { subjectId: requesterId, requestId, reason: 'harassment', block: true });
    // "Asked for money" freezes a volunteer at once, like anyone met through the request.
    await owner.mutation(api.reports.create, { subjectId: vol.profileId, requestId, reason: 'money', block: true });
    expect((await t.run((ctx) => ctx.db.get(vol.profileId)))?.status).toBe('frozen');
    const reports = await t.run((ctx) => ctx.db.query('moderationItems').collect());
    expect(reports.filter((r) => r.type === 'report').map((r) => [r.kind, r.subjectId])).toEqual([
      ['harassment', requesterId],
      ['money', vol.profileId],
    ]);

    let code: string | null = null;
    try {
      await stranger.as.mutation(api.reports.create, {
        subjectId: requesterId,
        requestId,
        reason: 'fake',
        block: false,
      });
    } catch (error) {
      code = readAppError(error)?.code ?? null;
    }
    expect(code).toBe('ERR_NOT_FOUND');
  });
});
