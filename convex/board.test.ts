/**
 * The volunteers' board and request view (SCR-V02 item 2, SCR-V03, F-703, story V02, PRD §3.3, Q-046):
 * `volunteers.board`, `getRequest`, `openCase` 📞, `claim` / `unclaim`, closing by the claiming volunteer, reports
 * from a volunteer on the case, and NTF-07 opening the volunteer's view.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { api, internal } from './_generated/api';
import type { Id } from './_generated/dataModel';
import { readAppError } from './_lib/errors';
import type { BoardFilters } from './rules/board';
import {
  approvedVolunteer,
  donor,
  insertProfile,
  postRequest,
  pushesTo,
  setupMatching,
  signIn,
  withPushToken,
  type MatchPlaces,
  type T,
} from './test.setup';

const NOW = Date.UTC(2026, 10, 28, 4, 0); // 10:00 in Dhaka
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const FAMILY_PHONE = '+8801812345678';

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});
afterEach(() => {
  vi.useRealTimers();
});

const all: BoardFilters = { group: null, component: null, claim: 'all', text: '' };
const page = { numItems: 20, cursor: null };
const request = (t: T, requestId: Id<'requests'>) => t.run((ctx) => ctx.db.get(requestId));
const volunteerRow = (t: T, id: Id<'volunteerProfiles'>) => t.run((ctx) => ctx.db.get(id));
const caseReveals = (t: T, requestId: Id<'requests'>) =>
  t.run(async (ctx) =>
    (
      await ctx.db
        .query('contactReveals')
        .withIndex('by_request', (q) => q.eq('requestId', requestId))
        .collect()
    ).filter((r) => r.reason === 'volunteer_case'),
  );

async function errorOf(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    return readAppError(error)?.code;
  }
  return 'no error';
}

/** A thana in Cox's Bazar (another district of the division). */
const coxThana = (t: T, where: MatchPlaces) =>
  t.run((ctx) =>
    ctx.db.insert('places', {
      level: 'upazila',
      code: '202294',
      nameEn: 'Ukhia',
      nameBn: 'উখিয়া',
      parentId: where.otherDistrict,
      lat: 21.28,
      lng: 92.1,
      isMetroThana: false,
      neighbourIds: [],
    }),
  );

let admins = 0;
async function admin(t: T, isDemo = false) {
  admins += 1;
  const { as, userId } = await signIn(t, `board-admin${admins}@example.com`);
  const profileId = await insertProfile(t, userId, {
    name: `Admin ${admins}`,
    firstName: 'Admin',
    role: 'admin',
    phoneVerified: true,
    phone: `+88016${String(admins).padStart(8, '0')}`,
    isDemo,
  });
  return { as, profileId };
}

describe('volunteers.board', () => {
  it('lists the open requests in the districts I cover, in board order, with no phone numbers', async () => {
    const { t, where } = await setupMatching();
    const vol = await approvedVolunteer(t, where);
    // Needed by 16:00 today ("today"), then two needed within 2 hours ("now"), the second posted later.
    const today = await postRequest(t, where, { neededBy: NOW + 6 * HOUR });
    vi.setSystemTime(NOW + 5 * MINUTE);
    const first = await postRequest(t, where, { bloodGroup: 'O-' });
    vi.setSystemTime(NOW + 9 * MINUTE);
    const second = await postRequest(t, where, { bloodGroup: 'not_sure', upazilaId: where.panchlaish });
    // Another district, a covered one and a closed one.
    const cox = await coxThana(t, where);
    await postRequest(t, where, { districtId: where.otherDistrict, upazilaId: cox });
    const covered = await postRequest(t, where);
    await t.run((ctx) => ctx.db.patch(covered.requestId, { status: 'covered', unitsConfirmed: 2 }));
    const closed = await postRequest(t, where);
    await closed.as.mutation(api.requests.close, { requestId: closed.requestId, reason: 'not_needed' });
    const hidden = await postRequest(t, where);
    await t.run((ctx) => ctx.db.patch(hidden.requestId, { hiddenByModerator: true }));

    vi.setSystemTime(NOW + 20 * MINUTE);
    const result = await vol.as.query(api.volunteers.board, { filters: all, paginationOpts: page });
    // "Now" first, the longest waiting at the top; covered last; the other district, closed and hidden never.
    expect(result.page.map((r) => r.requestId)).toEqual([
      first.requestId,
      second.requestId,
      today.requestId,
      covered.requestId,
    ]);
    expect(result).toMatchObject({ isDone: true, continueCursor: '4' });
    expect(result.page[0]).toMatchObject({
      status: 'live',
      urgency: 'now',
      bloodGroup: 'O-',
      unitsNeeded: 2,
      unitsConfirmed: 0,
      place: { en: 'Max Hospital, Mehedibag' },
      area: { en: 'Kotwali', bn: 'কোতোয়ালী' },
      waitingSince: expect.closeTo(NOW + 5 * MINUTE, -1),
      claim: { state: 'none', firstName: null },
      verified: false,
      slipPending: false,
    });
    // A thana-only volunteer sees the whole district (Panchlaish too); a covered request waits for nobody.
    expect(result.page[1]).toMatchObject({ bloodGroup: 'not_sure', area: { en: 'Panchlaish' } });
    expect(result.page[3]).toMatchObject({ status: 'covered', waitingSince: null });
    expect(JSON.stringify(result)).not.toMatch(/\+880|01812345678/);
  });

  it('filters by group, component, claim and hospital or area text, and pages through the order', async () => {
    const { t, where } = await setupMatching();
    const vol = await approvedVolunteer(t, where);
    const other = await approvedVolunteer(t, where);
    const b = await postRequest(t, where);
    const o = await postRequest(t, where, { bloodGroup: 'O+', component: 'platelets', upazilaId: where.panchlaish });
    const mine = await postRequest(t, where, { bloodGroup: 'A+', placeText: 'Chevron Clinic' });
    await vol.as.mutation(api.volunteers.claim, { requestId: mine.requestId });
    await other.as.mutation(api.volunteers.claim, { requestId: b.requestId });

    const ids = async (filters: Partial<BoardFilters>, as = vol.as) =>
      (await as.query(api.volunteers.board, { filters: { ...all, ...filters }, paginationOpts: page })).page.map(
        (r) => r.requestId,
      );
    expect(await ids({ group: 'O+' })).toEqual([o.requestId]);
    expect(await ids({ component: 'platelets' })).toEqual([o.requestId]);
    expect(await ids({ claim: 'unclaimed' })).toEqual([o.requestId]);
    expect(await ids({ claim: 'mine' })).toEqual([mine.requestId]);
    expect(await ids({ text: '  chevron ' })).toEqual([mine.requestId]);
    expect(await ids({ text: 'পাঁচলাইশ' })).toEqual([o.requestId]);

    // Who is on it: the claimer's first name, and whether that is me.
    const board = await vol.as.query(api.volunteers.board, { filters: all, paginationOpts: page });
    const claims = Object.fromEntries(board.page.map((r) => [r.requestId, r.claim]));
    expect(claims[b.requestId]).toEqual({ state: 'other', firstName: expect.stringMatching(/^Vol\d+$/) });
    expect(claims[mine.requestId]).toEqual({ state: 'mine', firstName: expect.stringMatching(/^Vol\d+$/) });

    const one = await vol.as.query(api.volunteers.board, {
      filters: all,
      paginationOpts: { numItems: 2, cursor: null },
    });
    expect(one).toMatchObject({ isDone: false, continueCursor: '2' });
    const two = await vol.as.query(api.volunteers.board, {
      filters: all,
      paginationOpts: { numItems: 2, cursor: one.continueCursor },
    });
    expect(two).toMatchObject({ isDone: true, continueCursor: '3' });
    expect([...one.page, ...two.page].map((r) => r.requestId)).toEqual(board.page.map((r) => r.requestId));
  });

  it('is for approved volunteers only, and keeps practice and real apart', async () => {
    const { t, where } = await setupMatching();
    const real = await postRequest(t, where);
    const practice = await approvedVolunteer(t, where, { profile: { isDemo: true } });
    expect(
      (await practice.as.query(api.volunteers.board, { filters: all, paginationOpts: page })).page.map(
        (r) => r.requestId,
      ),
    ).not.toContain(real.requestId);

    const member = await signIn(t, 'board-member@example.com');
    await insertProfile(t, member.userId, { name: 'Rina Akter', firstName: 'Rina' });
    expect(await errorOf(member.as.query(api.volunteers.board, { filters: all, paginationOpts: page }))).toBe(
      'ERR_FORBIDDEN',
    );
    expect(await errorOf(t.query(api.volunteers.board, { filters: all, paginationOpts: page }))).toBe(
      'ERR_UNAUTHENTICATED',
    );
    // An admin who never applied has no areas, so no board (the request view still opens, below).
    const boss = await admin(t);
    expect(await errorOf(boss.as.query(api.volunteers.board, { filters: all, paginationOpts: page }))).toBe(
      'ERR_FORBIDDEN',
    );
    const pending = await approvedVolunteer(t, where, { volunteer: { status: 'pending' } });
    expect(await errorOf(pending.as.query(api.volunteers.board, { filters: all, paginationOpts: page }))).toBe(
      'ERR_FORBIDDEN',
    );
  });
});

describe('volunteers.getRequest and openCase', () => {
  it('shows the request and confirmed donors by first name; the family number only after "Reveal number"', async () => {
    const { t, where } = await setupMatching();
    const vol = await approvedVolunteer(t, where);
    const { requestId, as: family } = await postRequest(t, where);
    const helper = await signIn(t, 'board-donor@example.com');
    await donor(t, where, { authUserId: helper.userId, profile: { firstName: 'Rahim' } });
    await t.mutation(internal.matching.startRequest, { requestId });
    await helper.as.mutation(api.responses.accept, {
      requestId,
      clientId: 'board-accept-0001',
      selfCheck: true,
      callMode: 'mutual',
    });

    const view = await vol.as.query(api.volunteers.getRequest, { requestId });
    expect(view).toMatchObject({
      request: { requestId, status: 'live', bloodGroup: 'B+', unitsConfirmed: 1, patientName: 'Amina Begum' },
      progress: { notified: 1, accepted: 1, confirmed: 1 },
      confirmedDonors: [{ firstName: 'Rahim' }],
      requester: { firstName: 'Karim', phone: null, paused: false },
      claim: { state: 'none', firstName: null },
      canClaim: true,
      canClose: false,
      canReport: false,
      practice: false,
    });
    // No number of anyone before the case is opened — not the family's, not the donor's.
    expect(JSON.stringify(view)).not.toMatch(/\+880|01812345678/);

    expect(await vol.as.mutation(api.volunteers.openCase, { requestId })).toEqual({ requesterPhone: FAMILY_PHONE });
    expect(await vol.as.mutation(api.volunteers.openCase, { requestId })).toEqual({ requesterPhone: FAMILY_PHONE });
    const after = await vol.as.query(api.volunteers.getRequest, { requestId });
    expect(after.requester?.phone).toBe(FAMILY_PHONE);
    expect(after.canReport).toBe(true);
    expect(JSON.stringify(after.confirmedDonors)).not.toContain('+880');

    // One reveal and one audit entry however often it is opened.
    expect(await caseReveals(t, requestId)).toEqual([
      expect.objectContaining({ viewerId: vol.profileId, subjectRole: 'requester', reason: 'volunteer_case' }),
    ]);
    const audit = await t.run((ctx) =>
      ctx.db
        .query('auditLog')
        .withIndex('by_action', (q) => q.eq('action', 'volunteer_case_opened'))
        .collect(),
    );
    expect(audit).toHaveLength(1);
    expect(JSON.stringify(audit)).not.toContain('+880');

    // Closed: read-only, and the number goes away.
    await family.mutation(api.requests.close, { requestId, reason: 'fulfilled' });
    const closed = await vol.as.query(api.volunteers.getRequest, { requestId });
    expect(closed).toMatchObject({ request: { status: 'closed' }, canClaim: false, canClose: false });
    expect(closed.requester?.phone).toBeNull();
    expect(await errorOf(vol.as.mutation(api.volunteers.openCase, { requestId }))).toBe('ERR_REQUEST_CLOSED');
  });

  it('is only for requests in my districts (any district for an admin), never across practice and real', async () => {
    const { t, where } = await setupMatching();
    const cox = await coxThana(t, where);
    const { requestId } = await postRequest(t, where, { districtId: where.otherDistrict, upazilaId: cox });
    const vol = await approvedVolunteer(t, where);
    expect(await errorOf(vol.as.query(api.volunteers.getRequest, { requestId }))).toBe('ERR_NOT_FOUND');
    expect(await errorOf(vol.as.mutation(api.volunteers.openCase, { requestId }))).toBe('ERR_NOT_FOUND');
    expect(await errorOf(vol.as.mutation(api.volunteers.claim, { requestId }))).toBe('ERR_NOT_FOUND');
    const coxVol = await approvedVolunteer(t, where, {
      volunteer: { upazilaIds: [], districtIds: [where.otherDistrict] },
    });
    expect((await coxVol.as.query(api.volunteers.getRequest, { requestId })).request.requestId).toBe(requestId);

    const boss = await admin(t);
    expect(await boss.as.query(api.volunteers.getRequest, { requestId })).toMatchObject({
      canClaim: false,
      canClose: true,
    });
    expect(await errorOf(boss.as.mutation(api.volunteers.claim, { requestId }))).toBe('ERR_FORBIDDEN');
    expect(await boss.as.mutation(api.volunteers.openCase, { requestId })).toEqual({ requesterPhone: FAMILY_PHONE });

    const practiceAdmin = await admin(t, true);
    expect(await errorOf(practiceAdmin.as.query(api.volunteers.getRequest, { requestId }))).toBe('ERR_NOT_FOUND');
    const member = await signIn(t, 'case-member@example.com');
    await insertProfile(t, member.userId, { name: 'Rina Akter', firstName: 'Rina' });
    expect(await errorOf(member.as.query(api.volunteers.getRequest, { requestId }))).toBe('ERR_FORBIDDEN');
    expect(await errorOf(member.as.mutation(api.volunteers.openCase, { requestId }))).toBe('ERR_FORBIDDEN');
  });

  it('no number while contact details are paused or across a block', async () => {
    const { t, where } = await setupMatching();
    const vol = await approvedVolunteer(t, where);
    const { requestId } = await postRequest(t, where);
    await vol.as.mutation(api.volunteers.openCase, { requestId });

    await t.run((ctx) => ctx.db.patch(requestId, { revealsFrozen: true }));
    expect(await vol.as.query(api.volunteers.getRequest, { requestId })).toMatchObject({
      requester: { phone: null, paused: true },
    });
    expect(await errorOf(vol.as.mutation(api.volunteers.openCase, { requestId }))).toBe('ERR_REVEALS_FROZEN');

    await t.run((ctx) => ctx.db.patch(requestId, { revealsFrozen: false }));
    const requesterId = (await request(t, requestId))!.requesterId;
    await t.run((ctx) => ctx.db.insert('blocks', { blockerId: requesterId, blockedId: vol.profileId }));
    expect((await vol.as.query(api.volunteers.getRequest, { requestId })).requester?.phone).toBeNull();
    expect(await errorOf(vol.as.mutation(api.volunteers.openCase, { requestId }))).toBe('ERR_BLOCKED');
  });
});

describe('volunteers.claim / unclaim and closing', () => {
  it('"I\'m on it" holds the request for one volunteer and counts in activeClaims; Release gives it back', async () => {
    const { t, where } = await setupMatching();
    const vol = await approvedVolunteer(t, where);
    const other = await approvedVolunteer(t, where);
    const { requestId } = await postRequest(t, where);

    await vol.as.mutation(api.volunteers.claim, { requestId });
    await vol.as.mutation(api.volunteers.claim, { requestId });
    expect((await request(t, requestId))?.claimedByVolunteerId).toBe(vol.volunteerProfileId);
    expect((await volunteerRow(t, vol.volunteerProfileId))?.activeClaims).toBe(1);
    const events = await t.run(async (ctx) =>
      (await ctx.db.query('events').collect()).filter((e) => e.name === 'volunteer_claimed'),
    );
    expect(events).toHaveLength(1);

    // Someone else's claim stays theirs; they see who has it and cannot release it.
    await other.as.mutation(api.volunteers.claim, { requestId });
    expect((await request(t, requestId))?.claimedByVolunteerId).toBe(vol.volunteerProfileId);
    expect(await other.as.query(api.volunteers.getRequest, { requestId })).toMatchObject({
      claim: { state: 'other', firstName: expect.stringMatching(/^Vol\d+$/) },
      canClaim: false,
      canClose: false,
    });
    expect(await errorOf(other.as.mutation(api.volunteers.unclaim, { requestId }))).toBe('ERR_FORBIDDEN');
    expect(await vol.as.query(api.volunteers.getRequest, { requestId })).toMatchObject({
      claim: { state: 'mine' },
      canClose: true,
    });

    await vol.as.mutation(api.volunteers.unclaim, { requestId });
    expect((await request(t, requestId))?.claimedByVolunteerId).toBeUndefined();
    expect((await volunteerRow(t, vol.volunteerProfileId))?.activeClaims).toBe(0);
    await vol.as.mutation(api.volunteers.unclaim, { requestId });
    expect((await volunteerRow(t, vol.volunteerProfileId))?.activeClaims).toBe(0);
  });

  it('the claiming volunteer (or an admin) may close it; closing and reopening move activeClaims', async () => {
    const { t, where } = await setupMatching();
    const vol = await approvedVolunteer(t, where);
    const other = await approvedVolunteer(t, where);
    const { requestId, as: family } = await postRequest(t, where);
    await vol.as.mutation(api.volunteers.claim, { requestId });

    expect(await errorOf(other.as.mutation(api.requests.close, { requestId, reason: 'fulfilled' }))).toBe(
      'ERR_NOT_FOUND',
    );
    await vol.as.mutation(api.requests.close, { requestId, reason: 'fulfilled' });
    expect(await request(t, requestId)).toMatchObject({ status: 'closed', closeReason: 'fulfilled' });
    expect((await volunteerRow(t, vol.volunteerProfileId))?.activeClaims).toBe(0);
    expect(await errorOf(vol.as.mutation(api.volunteers.claim, { requestId }))).toBe('ERR_REQUEST_CLOSED');
    expect(await errorOf(vol.as.mutation(api.volunteers.unclaim, { requestId }))).toBe('ERR_REQUEST_CLOSED');

    // The family reopens it: the volunteer is still on it.
    await family.mutation(api.requests.reopen, { requestId });
    expect((await volunteerRow(t, vol.volunteerProfileId))?.activeClaims).toBe(1);

    const boss = await admin(t);
    await boss.as.mutation(api.requests.close, { requestId, reason: 'not_needed' });
    expect(await request(t, requestId)).toMatchObject({ status: 'closed', closeReason: 'not_needed' });
    expect((await volunteerRow(t, vol.volunteerProfileId))?.activeClaims).toBe(0);
  });

  it('a volunteer who claimed it or opened the case may report the family; one with neither may not', async () => {
    const { t, where } = await setupMatching();
    const claimer = await approvedVolunteer(t, where);
    const opener = await approvedVolunteer(t, where);
    const bystander = await approvedVolunteer(t, where);
    const { requestId } = await postRequest(t, where);
    const requesterId = (await request(t, requestId))!.requesterId;
    await claimer.as.mutation(api.volunteers.claim, { requestId });
    await opener.as.mutation(api.volunteers.openCase, { requestId });

    await claimer.as.mutation(api.reports.create, { subjectId: requesterId, requestId, reason: 'fake', block: false });
    await opener.as.mutation(api.reports.create, { subjectId: requesterId, requestId, reason: 'fake', block: false });
    expect(
      await errorOf(
        bystander.as.mutation(api.reports.create, { subjectId: requesterId, requestId, reason: 'fake', block: false }),
      ),
    ).toBe('ERR_NOT_FOUND');
    const reports = await t.run((ctx) => ctx.db.query('moderationItems').collect());
    expect(reports.filter((r) => r.type === 'report' && r.subjectId === requesterId)).toHaveLength(2);
  });
});

describe('a claim never outlives the volunteer (review of PR #13)', () => {
  const DAY = 24 * HOUR;
  /** The escalations planned for a request (each re-checks everything when it runs). */
  const escalations = (t: T, requestId: Id<'requests'>) =>
    t.run(async (ctx) =>
      (await ctx.db.system.query('_scheduled_functions').collect()).filter(
        (job) => job.name.includes('escalate') && (job.args[0] as { requestId?: string })?.requestId === requestId,
      ),
    );

  it('suspended, banned, frozen or out of the volunteer role → off duty, claims released, escalation planned', async () => {
    const { t, where } = await setupMatching();
    const boss = await admin(t);
    const cases = [
      (vol: { profileId: Id<'profiles'> }) =>
        boss.as.mutation(api.admin.people.setStatus, {
          profileId: vol.profileId,
          status: 'suspended',
          reason: 'Asked a family for money',
          until: Date.now() + 3 * DAY,
        }),
      (vol: { profileId: Id<'profiles'> }) =>
        boss.as.mutation(api.admin.people.setStatus, {
          profileId: vol.profileId,
          status: 'banned',
          reason: 'Asked a family for money',
        }),
      (vol: { profileId: Id<'profiles'> }) =>
        boss.as.mutation(api.admin.people.setRole, {
          profileId: vol.profileId,
          role: 'member',
          reason: 'Stepped back from volunteering',
        }),
      (vol: { profileId: Id<'profiles'> }) =>
        t.mutation(internal.admin.ops.setStatus, {
          profileId: vol.profileId,
          status: 'frozen',
          reason: 'Fraud check by the operations team',
        }),
    ];
    for (const act of cases) {
      const vol = await approvedVolunteer(t, where, { volunteer: { onDuty: true, onDutySince: Date.now() } });
      const { requestId } = await postRequest(t, where);
      await vol.as.mutation(api.volunteers.claim, { requestId });
      const before = (await escalations(t, requestId)).length;

      await act(vol);
      expect((await request(t, requestId))?.claimedByVolunteerId).toBeUndefined();
      expect(await volunteerRow(t, vol.volunteerProfileId)).toMatchObject({ onDuty: false, activeClaims: 0 });
      expect((await escalations(t, requestId)).length).toBe(before + 1);
      // Someone else can take it now.
      const next = await approvedVolunteer(t, where);
      await next.as.mutation(api.volunteers.claim, { requestId });
      expect((await request(t, requestId))?.claimedByVolunteerId).toBe(next.volunteerProfileId);
    }
  });

  it('"Asked for money" about the hotline volunteer freezes them and releases their claim', async () => {
    const { t, where } = await setupMatching();
    const vol = await approvedVolunteer(t, where);
    const { requestId, as: family } = await postRequest(t, where);
    const requesterId = (await request(t, requestId))!.requesterId;
    await vol.as.mutation(api.volunteers.claim, { requestId });
    await t.run((ctx) =>
      ctx.db.insert('contactReveals', {
        requestId,
        viewerId: requesterId,
        subjectId: vol.profileId,
        subjectRole: 'volunteer',
        reason: 'volunteer_hotline',
        expiresAt: Date.now() + DAY,
        isDemo: false,
      }),
    );
    await family.mutation(api.reports.create, { subjectId: vol.profileId, requestId, reason: 'money', block: false });
    expect((await t.run((ctx) => ctx.db.get(vol.profileId)))?.status).toBe('frozen');
    expect((await request(t, requestId))?.claimedByVolunteerId).toBeUndefined();
    expect((await volunteerRow(t, vol.volunteerProfileId))?.activeClaims).toBe(0);
  });

  it('a reopened request comes back unclaimed when its volunteer can no longer act', async () => {
    const { t, where } = await setupMatching();
    const vol = await approvedVolunteer(t, where);
    const boss = await admin(t);
    const { requestId, as: family } = await postRequest(t, where);
    await vol.as.mutation(api.volunteers.claim, { requestId });
    await family.mutation(api.requests.close, { requestId, reason: 'not_needed' });
    expect((await request(t, requestId))?.claimedByVolunteerId).toBe(vol.volunteerProfileId);

    await boss.as.mutation(api.admin.people.setStatus, {
      profileId: vol.profileId,
      status: 'suspended',
      reason: 'Did not answer families',
      until: Date.now() + 3 * DAY,
    });
    await family.mutation(api.requests.reopen, { requestId });
    expect(await request(t, requestId)).toMatchObject({ status: 'live' });
    expect((await request(t, requestId))?.claimedByVolunteerId).toBeUndefined();
    expect((await volunteerRow(t, vol.volunteerProfileId))?.activeClaims).toBe(0);
    expect(await vol.as.query(api.volunteers.getRequest, { requestId }).catch((e) => readAppError(e)?.code)).toBe(
      'ERR_FORBIDDEN',
    );
  });
});

describe('the board past 100 requests (review of PR #13)', () => {
  it('"Show more" keeps reaching new requests: a page is as long as asked', async () => {
    const { t, where } = await setupMatching();
    const vol = await approvedVolunteer(t, where);
    const { requestId } = await postRequest(t, where);
    const original = (await request(t, requestId))!;
    await t.run(async (ctx) => {
      const { _id, _creationTime, ...copy } = original;
      for (let i = 0; i < 129; i += 1) await ctx.db.insert('requests', { ...copy, clientId: `copy-${i}` });
    });
    const shown = async (numItems: number) =>
      vol.as.query(api.volunteers.board, { filters: all, paginationOpts: { numItems, cursor: null } });
    expect(await shown(100)).toMatchObject({ isDone: false });
    const longer = await shown(120);
    expect(longer.page).toHaveLength(120);
    expect(longer.isDone).toBe(false);
    const all130 = await shown(140);
    expect(all130.page).toHaveLength(130);
    expect(all130.isDone).toBe(true);
    expect(new Set(all130.page.map((r) => r.requestId)).size).toBe(130);
  });
});

describe('NTF-07 opens the volunteer request view', () => {
  it('links the escalation alert to /volunteer/request/<id>', async () => {
    const { t, where } = await setupMatching();
    const boss = await admin(t);
    await withPushToken(t, boss.profileId);
    // "Not sure" has no waves, so it escalates once its interval has passed.
    const { requestId } = await postRequest(t, where, { bloodGroup: 'not_sure' });
    await t.mutation(internal.matching.escalate, { requestId });
    const pushes = await pushesTo(t, boss.profileId);
    expect(pushes.find((p) => p.title?.startsWith('No donor yet'))?.data).toMatchObject({
      url: `/volunteer/request/${requestId}`,
    });
  });
});
