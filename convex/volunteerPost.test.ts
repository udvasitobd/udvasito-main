/**
 * A volunteer posts for a family from a public post, and the family takes it over (SCR-V05, US-V04, F-211, Q-080):
 * `requests.create` with `source: "volunteer_paste"`, `requests.familyPosts`, `requests.claimFamilyPost` — who may,
 * what is stored, the label facts, the numbers that move with a takeover (PRD §3.3, S-23) and the practice line.
 * Fake timers keep the push component from calling Expo.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { api, internal } from './_generated/api';
import type { Id } from './_generated/dataModel';
import { readAppError } from './_lib/errors';
import { defaultSettings } from './rules/settings';
import {
  approvedVolunteer,
  donor,
  insertProfile,
  requestArgs,
  setupMatching,
  signIn,
  type MatchPlaces,
  type ProfileOverrides,
  type T,
} from './test.setup';

const NOW = Date.UTC(2026, 11, 1, 4, 0); // 10:00 in Dhaka
/** The number in the family's post (`requestArgs`), as stored. */
const FAMILY_PHONE = '+8801812345678';

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});
afterEach(() => {
  vi.useRealTimers();
});

const codeOf = async (promise: Promise<unknown>) => {
  try {
    await promise;
    return null;
  } catch (error) {
    return readAppError(error)?.code ?? `non-app error: ${String(error)}`;
  }
};

const setFeature = (t: T, volunteerPost: boolean) =>
  t.run(async (ctx) => {
    const value = { ...defaultSettings().features, volunteerPost };
    const row = await ctx.db
      .query('settings')
      .withIndex('by_key', (q) => q.eq('key', 'features'))
      .unique();
    if (row) await ctx.db.patch(row._id, { value });
    else await ctx.db.insert('settings', { key: 'features', value });
  });

let people = 0;
async function person(t: T, overrides: ProfileOverrides = {}) {
  people += 1;
  const { as, userId } = await signIn(t, `post-person${people}@example.com`);
  const profileId = await insertProfile(t, userId, overrides);
  return { as, profileId };
}

/** The family member whose verified number is the one in the post. */
const family = (t: T, overrides: ProfileOverrides = {}) =>
  person(t, { firstName: 'Amina', phone: FAMILY_PHONE, phoneVerified: true, ...overrides });

const pasted = (where: MatchPlaces, overrides: Record<string, unknown> = {}) =>
  requestArgs(where, { source: 'volunteer_paste', aiAssisted: true, ...overrides });

/** The switch on, a volunteer covering Kotwali, and their post for a family (1 bag). */
async function scene() {
  const { t, where } = await setupMatching();
  await setFeature(t, true);
  const volunteer = await approvedVolunteer(t, where);
  const { requestId } = await volunteer.as.mutation(api.requests.create, pasted(where, { unitsNeeded: 1 }));
  return { t, where, volunteer, requestId };
}

const requestOf = (t: T, requestId: Id<'requests'>) => t.run((ctx) => ctx.db.get(requestId));
const revealsOf = (t: T, requestId: Id<'requests'>) =>
  t.run((ctx) =>
    ctx.db
      .query('contactReveals')
      .withIndex('by_request', (q) => q.eq('requestId', requestId))
      .collect(),
  );
const eventsNamed = (t: T, name: string) =>
  t.run(async (ctx) => (await ctx.db.query('events').collect()).filter((e) => e.name === name));

describe('posting for a family (requests.create, source volunteer_paste)', () => {
  it('is for volunteers and admins while the switch is on; a member or a switched-off app gets ERR_FORBIDDEN', async () => {
    const { t, where } = await setupMatching();
    const volunteer = await approvedVolunteer(t, where);
    expect(await codeOf(volunteer.as.mutation(api.requests.create, pasted(where)))).toBe('ERR_FORBIDDEN');

    await setFeature(t, true);
    const member = await person(t, { phoneVerified: true });
    expect(await codeOf(member.as.mutation(api.requests.create, pasted(where)))).toBe('ERR_FORBIDDEN');
    expect(await codeOf(volunteer.as.mutation(api.requests.create, pasted(where)))).toBeNull();
    const admin = await person(t, { role: 'admin', phone: '+8801512345678', phoneVerified: true });
    expect(await codeOf(admin.as.mutation(api.requests.create, pasted(where)))).toBeNull();
    // A member's own pasted post is still their own request.
    expect(await codeOf(member.as.mutation(api.requests.create, requestArgs(where, { source: 'paste' })))).toBeNull();
  });

  it('stores who posted it and never marks the number verified — even the volunteer’s own', async () => {
    const { t, where } = await setupMatching();
    await setFeature(t, true);
    const volunteer = await approvedVolunteer(t, where);
    const own = (await t.run((ctx) => ctx.db.get(volunteer.profileId)))!.phone;
    const { requestId } = await volunteer.as.mutation(
      api.requests.create,
      pasted(where, { contactPhone: `0${own.slice(4)}` }),
    );
    const row = await requestOf(t, requestId);
    expect(row).toMatchObject({
      requesterId: volunteer.profileId,
      createdByVolunteerId: volunteer.profileId,
      source: 'volunteer_paste',
      contactPhone: own,
      contactPhoneVerified: false,
      isDemo: false,
    });
    expect((await eventsNamed(t, 'request_published')).at(-1)?.props).toEqual({
      aiAssisted: true,
      source: 'volunteer_paste',
    });
    // The volunteer follows it on SCR-M03, with the label.
    const owner = await volunteer.as.query(api.requests.getForOwner, { requestId });
    expect(owner.request).toMatchObject({ volunteerPosted: true, phoneVerified: false });
  });

  it('counts toward the volunteer’s open-request limit until the family takes it over', async () => {
    const { t, where } = await setupMatching();
    await setFeature(t, true);
    const volunteer = await approvedVolunteer(t, where);
    await volunteer.as.mutation(api.requests.create, pasted(where));
    await volunteer.as.mutation(api.requests.create, pasted(where));
    expect(await codeOf(volunteer.as.mutation(api.requests.create, pasted(where)))).toBe('ERR_OPEN_REQUEST_LIMIT');
  });

  it('stays in the practice area', async () => {
    const { t, where } = await setupMatching();
    await setFeature(t, true);
    const volunteer = await approvedVolunteer(t, where, { profile: { isDemo: true } });
    const { requestId } = await volunteer.as.mutation(api.requests.create, pasted(where));
    expect((await requestOf(t, requestId))?.isDemo).toBe(true);
    // A real member with the number in the post neither sees nor takes over a practice post.
    const real = await family(t);
    expect(await real.as.query(api.requests.familyPosts, {})).toEqual([]);
    expect(await codeOf(real.as.mutation(api.requests.claimFamilyPost, { requestId }))).toBe('ERR_NOT_FOUND');
  });
});

describe('the label and the name next to the family’s number', () => {
  it('donors, volunteers and the public page see "posted by a volunteer"; no volunteer name with the family’s number', async () => {
    const { t, where, volunteer, requestId } = await scene();
    people += 1;
    const { as: donorAs, userId } = await signIn(t, `post-donor${people}@example.com`);
    await donor(t, where, { authUserId: userId, profile: { firstName: 'Nasrin' } });
    await t.mutation(internal.matching.startRequest, { requestId });
    await donorAs.mutation(api.responses.accept, {
      requestId,
      clientId: 'post-tap-0001',
      selfCheck: true,
      callMode: 'mutual',
    });

    const forDonor = await donorAs.query(api.responses.getForDonor, { requestId });
    expect(forDonor.request.volunteerPosted).toBe(true);
    expect(forDonor.requester).toEqual({ firstName: null, phone: FAMILY_PHONE });
    expect(forDonor.trackRecord).toBeNull();

    const other = await approvedVolunteer(t, where);
    const forVolunteer = await other.as.query(api.volunteers.getRequest, { requestId });
    expect(forVolunteer.request.volunteerPosted).toBe(true);
    expect(forVolunteer.requester?.firstName).toBeNull();
    const board = await other.as.query(api.volunteers.board, {
      filters: { group: null, component: null, claim: 'all', text: '' },
      paginationOpts: { numItems: 10, cursor: null },
    });
    expect(board.page.find((item) => item.requestId === requestId)?.volunteerPosted).toBe(true);

    const slug = (await requestOf(t, requestId))!.publicSlug;
    await t.run(async (ctx) => {
      const row = await ctx.db
        .query('settings')
        .withIndex('by_key', (q) => q.eq('key', 'features'))
        .unique();
      await ctx.db.patch(row!._id, {
        value: { ...defaultSettings().features, volunteerPost: true, sharedLinks: true },
      });
    });
    expect((await t.query(api.requests.publicView, { slug })).volunteerPosted).toBe(true);

    // After the takeover the family's own name shows; the label stays.
    const amina = await family(t);
    await amina.as.mutation(api.requests.claimFamilyPost, { requestId });
    const after = await donorAs.query(api.responses.getForDonor, { requestId });
    expect(after.request).toMatchObject({ volunteerPosted: true, phoneVerified: true });
    expect(after.requester).toEqual({ firstName: 'Amina', phone: FAMILY_PHONE });
    expect(after.trackRecord).not.toBeNull();
    expect(volunteer.profileId).not.toBe(amina.profileId);
  });
});

describe('the family takes it over (requests.familyPosts, requests.claimFamilyPost)', () => {
  it('lists the volunteer’s posts with the caller’s verified number, and nothing otherwise', async () => {
    const { t, where, volunteer, requestId } = await scene();
    const amina = await family(t);
    expect(await amina.as.query(api.requests.familyPosts, {})).toEqual([
      {
        requestId,
        bloodGroup: 'B+',
        component: 'whole_blood',
        place: { en: 'Max Hospital, Mehedibag', bn: 'Max Hospital, Mehedibag' },
        area: { en: 'Kotwali', bn: 'কোতোয়ালী' },
      },
    ]);
    // The same number, not verified; another verified number; the volunteer themself.
    const unverified = await person(t, { phone: FAMILY_PHONE, phoneVerified: false });
    expect(await unverified.as.query(api.requests.familyPosts, {})).toEqual([]);
    const stranger = await person(t, { phone: '+8801612345678', phoneVerified: true });
    expect(await stranger.as.query(api.requests.familyPosts, {})).toEqual([]);
    expect(await volunteer.as.query(api.requests.familyPosts, {})).toEqual([]);
    // A family's own request with that number is theirs already, not a volunteer's post.
    const cousin = await person(t, { phone: '+8801312345678', phoneVerified: true });
    await cousin.as.mutation(api.requests.create, requestArgs(where));
    expect(await amina.as.query(api.requests.familyPosts, {})).toHaveLength(1);
    // A closed post is not offered; nor anything while the switch is off.
    await t.run((ctx) => ctx.db.patch(requestId, { status: 'covered' }));
    expect(await amina.as.query(api.requests.familyPosts, {})).toHaveLength(1);
    await setFeature(t, false);
    expect(await amina.as.query(api.requests.familyPosts, {})).toEqual([]);
    await setFeature(t, true);
    await t.run((ctx) => ctx.db.patch(requestId, { status: 'closed', closedAt: NOW, closeReason: 'not_needed' }));
    expect(await amina.as.query(api.requests.familyPosts, {})).toEqual([]);
  });

  it('makes the family the requester, with their number verified, once', async () => {
    const { t, volunteer, requestId } = await scene();
    const amina = await family(t);
    expect(await amina.as.mutation(api.requests.claimFamilyPost, { requestId })).toBeNull();

    expect(await requestOf(t, requestId)).toMatchObject({
      requesterId: amina.profileId,
      createdByVolunteerId: volunteer.profileId,
      contactPhoneVerified: true,
      source: 'volunteer_paste',
    });
    const owner = await amina.as.query(api.requests.getForOwner, { requestId });
    expect(owner.request).toMatchObject({ volunteerPosted: true, phoneVerified: true });
    const mine = await amina.as.query(api.requests.listMine, {
      status: 'active',
      paginationOpts: { numItems: 10, cursor: null },
    });
    expect(mine.page.map((r) => r.requestId)).toEqual([requestId]);
    expect(await codeOf(volunteer.as.query(api.requests.getForOwner, { requestId }))).toBe('ERR_NOT_FOUND');
    expect(await amina.as.query(api.requests.familyPosts, {})).toEqual([]);
    expect(await codeOf(amina.as.mutation(api.requests.claimFamilyPost, { requestId }))).toBe('ERR_NOT_FOUND');

    const audit = await t.run((ctx) =>
      ctx.db
        .query('auditLog')
        .withIndex('by_action', (q) => q.eq('action', 'family_post_claimed'))
        .collect(),
    );
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({
      actorId: amina.profileId,
      actorRole: 'member',
      targetType: 'request',
      targetId: requestId,
      isDemo: false,
    });
    expect(JSON.stringify(audit[0])).not.toContain(FAMILY_PHONE);
    const events = await eventsNamed(t, 'family_post_claimed');
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ requestId, actorRole: 'member' });
  });

  it('refuses everyone and everything else with ERR_NOT_FOUND', async () => {
    const { t, where, volunteer, requestId } = await scene();
    const unverified = await person(t, { phone: FAMILY_PHONE, phoneVerified: false });
    expect(await codeOf(unverified.as.mutation(api.requests.claimFamilyPost, { requestId }))).toBe('ERR_NOT_FOUND');
    const stranger = await person(t, { phone: '+8801612345678', phoneVerified: true });
    expect(await codeOf(stranger.as.mutation(api.requests.claimFamilyPost, { requestId }))).toBe('ERR_NOT_FOUND');
    expect(await codeOf(volunteer.as.mutation(api.requests.claimFamilyPost, { requestId }))).toBe('ERR_NOT_FOUND');

    const amina = await family(t);
    await setFeature(t, false);
    expect(await codeOf(amina.as.mutation(api.requests.claimFamilyPost, { requestId }))).toBe('ERR_NOT_FOUND');
    await setFeature(t, true);

    // Someone's own request with the family's number is not a volunteer's post.
    const cousin = await person(t, { phone: '+8801312345678', phoneVerified: true });
    const { requestId: cousins } = await cousin.as.mutation(api.requests.create, requestArgs(where));
    expect(await codeOf(amina.as.mutation(api.requests.claimFamilyPost, { requestId: cousins }))).toBe('ERR_NOT_FOUND');
    // Hidden by a moderator, or closed.
    await t.run((ctx) => ctx.db.patch(requestId, { hiddenByModerator: true }));
    expect(await codeOf(amina.as.mutation(api.requests.claimFamilyPost, { requestId }))).toBe('ERR_NOT_FOUND');
    await t.run((ctx) =>
      ctx.db.patch(requestId, { hiddenByModerator: false, status: 'closed', closedAt: NOW, closeReason: 'fulfilled' }),
    );
    expect(await codeOf(amina.as.mutation(api.requests.claimFamilyPost, { requestId }))).toBe('ERR_NOT_FOUND');
    expect((await requestOf(t, requestId))?.requesterId).toBe(volunteer.profileId);
  });

  it('moves the numbers already shared: donors keep the family’s number, the family sees theirs, the volunteer’s end', async () => {
    const { t, where, volunteer, requestId } = await scene();
    await t.run((ctx) => ctx.db.patch(requestId, { unitsNeeded: 2 }));
    people += 1;
    const nasrin = await signIn(t, `post-donor${people}@example.com`);
    const nasrinIds = await donor(t, where, { authUserId: nasrin.userId, profile: { firstName: 'Nasrin' } });
    people += 1;
    const tanvir = await signIn(t, `post-donor${people}@example.com`);
    await donor(t, where, { authUserId: tanvir.userId, profile: { firstName: 'Tanvir' } });
    await t.mutation(internal.matching.startRequest, { requestId });
    await nasrin.as.mutation(api.responses.accept, {
      requestId,
      clientId: 'post-tap-0101',
      selfCheck: true,
      callMode: 'mutual',
    });
    await tanvir.as.mutation(api.responses.accept, {
      requestId,
      clientId: 'post-tap-0102',
      selfCheck: true,
      callMode: 'donor_calls',
    });
    const nasrinPhone = (await t.run((ctx) => ctx.db.get(nasrinIds.profileId)))!.phone;
    const before = await volunteer.as.query(api.requests.getForOwner, { requestId });
    expect(before.confirmedDonors.map((d) => [d.firstName, d.phone])).toEqual([
      ['Nasrin', nasrinPhone],
      ['Tanvir', null],
    ]);

    // A hotline volunteer the family was shown on this request (V09).
    const hotline = await approvedVolunteer(t, where);
    await t.run((ctx) =>
      ctx.db.insert('contactReveals', {
        requestId,
        viewerId: volunteer.profileId,
        subjectId: hotline.profileId,
        subjectRole: 'volunteer',
        reason: 'volunteer_hotline',
        expiresAt: NOW + 60 * 60 * 1000,
        isDemo: false,
      }),
    );

    const amina = await family(t);
    await amina.as.mutation(api.requests.claimFamilyPost, { requestId });

    // Both donors still see the family's number, now under the family's name.
    for (const as of [nasrin.as, tanvir.as]) {
      expect((await as.query(api.responses.getForDonor, { requestId })).requester).toEqual({
        firstName: 'Amina',
        phone: FAMILY_PHONE,
      });
    }
    // The family sees Nasrin's number; Tanvir chose to call them.
    const after = await amina.as.query(api.requests.getForOwner, { requestId });
    expect(after.confirmedDonors.map((d) => [d.firstName, d.phone, d.callMode])).toEqual([
      ['Nasrin', nasrinPhone, 'mutual'],
      ['Tanvir', null, 'donor_calls'],
    ]);
    // Still showing a minute later (an ended reveal ends at the claim; the clock inside a function may be 1 ms on).
    const aMinuteOn = Date.now() + 60_000;
    const live = (await revealsOf(t, requestId)).filter((r) => r.expiresAt > aMinuteOn);
    expect(live.filter((r) => r.viewerId === volunteer.profileId || r.subjectId === volunteer.profileId)).toEqual([]);
    expect(
      live.some(
        (r) => r.viewerId === amina.profileId && r.subjectId === hotline.profileId && r.reason === 'volunteer_hotline',
      ),
    ).toBe(true);
    // Each moved reveal is a new row with its audit entry.
    const shown = await t.run((ctx) =>
      ctx.db
        .query('auditLog')
        .withIndex('by_action', (q) => q.eq('action', 'contact_revealed'))
        .collect(),
    );
    expect(shown.filter((a) => a.actorId === amina.profileId)).toHaveLength(2);
  });

  it('keeps to S-23: past the family’s limit for the day, a donor’s number is not moved and they call the family', async () => {
    const { t, where, requestId } = await scene();
    await t.run((ctx) => ctx.db.patch(requestId, { unitsNeeded: 2 }));
    const signUp = async (firstName: string) => {
      people += 1;
      const signedIn = await signIn(t, `post-donor${people}@example.com`);
      return { ...signedIn, ...(await donor(t, where, { authUserId: signedIn.userId, profile: { firstName } })) };
    };
    const donors = [await signUp('Nasrin'), await signUp('Tanvir')];
    await t.mutation(internal.matching.startRequest, { requestId });
    for (const [i, { as }] of donors.entries())
      await as.mutation(api.responses.accept, {
        requestId,
        clientId: `post-tap-020${i}`,
        selfCheck: true,
        callMode: 'mutual',
      });
    // The volunteer was shown both numbers; the family may be shown one a day.
    await t.run((ctx) => ctx.db.insert('settings', { key: 'revealsPerRequesterPerDay', value: 1 }));

    const amina = await family(t);
    await amina.as.mutation(api.requests.claimFamilyPost, { requestId });
    const after = await amina.as.query(api.requests.getForOwner, { requestId });
    const nasrinPhone = (await t.run((ctx) => ctx.db.get(donors[0]!.profileId)))!.phone;
    expect(after.confirmedDonors.map((d) => [d.firstName, d.phone, d.callMode])).toEqual([
      ['Nasrin', nasrinPhone, 'mutual'],
      ['Tanvir', null, 'donor_calls'],
    ]);
    for (const { as } of donors)
      expect((await as.query(api.responses.getForDonor, { requestId })).requester?.phone).toBe(FAMILY_PHONE);
  });
});

describe('around the takeover: alerts, blocks, a retry, merge suggestions and the volunteer leaving', () => {
  const answersOn = (t: T, requestId: Id<'requests'>) =>
    t.run((ctx) =>
      ctx.db
        .query('responses')
        .withIndex('by_request_state', (q) => q.eq('requestId', requestId))
        .collect(),
    );
  const signUp = async (t: T, where: MatchPlaces, firstName: string) => {
    people += 1;
    const signedIn = await signIn(t, `post-donor${people}@example.com`);
    return { ...signedIn, ...(await donor(t, where, { authUserId: signedIn.userId, profile: { firstName } })) };
  };
  const accept = (as: Awaited<ReturnType<typeof signIn>>['as'], requestId: Id<'requests'>, clientId: string) =>
    as.mutation(api.responses.accept, { requestId, clientId, selfCheck: true, callMode: 'mutual' });

  it('never alerts the family for their own post while the volunteer holds it', async () => {
    const { t, where, requestId } = await scene();
    people += 1;
    const amina = await signIn(t, `post-donor${people}@example.com`);
    const aminaIds = await donor(t, where, {
      authUserId: amina.userId,
      profile: { firstName: 'Amina', phone: FAMILY_PHONE, phoneVerified: true },
    });
    const nasrin = await signUp(t, where, 'Nasrin');
    await t.mutation(internal.matching.startRequest, { requestId });
    const alerted = (await answersOn(t, requestId)).map((r) => r.donorId);
    expect(alerted).toContain(nasrin.profileId);
    expect(alerted).not.toContain(aminaIds.profileId);
  });

  it('ends the family’s own answer to it at the takeover, and the place is filled again', async () => {
    const { t, where, requestId } = await scene();
    // Amina was alerted with another number, said yes, then verified the number in the post.
    const amina = await signUp(t, where, 'Amina');
    await t.mutation(internal.matching.startRequest, { requestId });
    await accept(amina.as, requestId, 'post-tap-0301');
    expect((await requestOf(t, requestId))?.status).toBe('covered');
    await t.run((ctx) => ctx.db.patch(amina.profileId, { phone: FAMILY_PHONE, phoneVerified: true }));

    await amina.as.mutation(api.requests.claimFamilyPost, { requestId });
    const own = (await answersOn(t, requestId)).find((r) => r.donorId === amina.profileId);
    expect(own?.state).toBe('withdrew');
    expect(await requestOf(t, requestId)).toMatchObject({ requesterId: amina.profileId, unitsConfirmed: 0 });
    expect((await requestOf(t, requestId))?.status).toBe('live');
    expect((await eventsNamed(t, 'donor_withdrew')).map((e) => e.props)).toEqual([{ from: 'confirmed', own: true }]);
    const owner = await amina.as.query(api.requests.getForOwner, { requestId });
    expect(owner.confirmedDonors).toEqual([]);
    const live = (await revealsOf(t, requestId)).filter((r) => r.expiresAt > Date.now() + 60_000);
    expect(live.filter((r) => r.viewerId === amina.profileId || r.subjectId === amina.profileId)).toEqual([]);
  });

  it('releases the place of a donor the family blocked, without moving any number between them', async () => {
    const { t, where, requestId } = await scene();
    await t.run((ctx) => ctx.db.patch(requestId, { unitsNeeded: 2 }));
    const nasrin = await signUp(t, where, 'Nasrin');
    const tanvir = await signUp(t, where, 'Tanvir');
    await t.mutation(internal.matching.startRequest, { requestId });
    await accept(nasrin.as, requestId, 'post-tap-0401');
    await accept(tanvir.as, requestId, 'post-tap-0402');
    const amina = await family(t);
    await amina.as.mutation(api.blocks.create, { profileId: nasrin.profileId });
    // Before the takeover the request is not Amina's, so the block released nothing.
    expect((await answersOn(t, requestId)).filter((r) => r.state === 'confirmed')).toHaveLength(2);

    await amina.as.mutation(api.requests.claimFamilyPost, { requestId });
    const answers = await answersOn(t, requestId);
    expect(answers.find((r) => r.donorId === nasrin.profileId)?.state).toBe('withdrew');
    expect(answers.find((r) => r.donorId === tanvir.profileId)?.state).toBe('confirmed');
    expect((await eventsNamed(t, 'donor_withdrew')).map((e) => e.props)).toEqual([
      { from: 'confirmed', blocked: true },
    ]);
    const owner = await amina.as.query(api.requests.getForOwner, { requestId });
    expect(owner.confirmedDonors.map((d) => d.firstName)).toEqual(['Tanvir']);
    const between = (await revealsOf(t, requestId)).filter(
      (r) =>
        r.expiresAt > Date.now() + 60_000 &&
        [r.viewerId, r.subjectId].includes(amina.profileId) &&
        [r.viewerId, r.subjectId].includes(nasrin.profileId),
    );
    expect(between).toEqual([]);
    expect((await nasrin.as.query(api.responses.getForDonor, { requestId })).requester).toBeNull();
  });

  it('a retry of the volunteer’s post after the takeover says it is the family’s now', async () => {
    const { t, where } = await setupMatching();
    await setFeature(t, true);
    const volunteer = await approvedVolunteer(t, where);
    const args = pasted(where, { clientId: 'post-retry-0001' });
    const first = await volunteer.as.mutation(api.requests.create, args);
    expect(first).toEqual({ requestId: first.requestId, existing: false });
    expect(await volunteer.as.mutation(api.requests.create, args)).toEqual({
      requestId: first.requestId,
      existing: true,
    });
    const amina = await family(t);
    await amina.as.mutation(api.requests.claimFamilyPost, { requestId: first.requestId });
    expect(await volunteer.as.mutation(api.requests.create, args)).toEqual({
      requestId: first.requestId,
      existing: true,
      handedOver: true,
    });
    expect(await amina.as.mutation(api.requests.create, args)).toEqual({ requestId: first.requestId, existing: true });
    const other = await approvedVolunteer(t, where);
    expect(await codeOf(other.as.mutation(api.requests.create, args))).toBe('ERR_FORBIDDEN');
  });

  it('a merge suggestion never names the volunteer as the family', async () => {
    const { t, where, volunteer, requestId } = await scene();
    await t.run(async (ctx) => {
      const row = await ctx.db
        .query('settings')
        .withIndex('by_key', (q) => q.eq('key', 'features'))
        .unique();
      await ctx.db.patch(row!._id, {
        value: { ...defaultSettings().features, volunteerPost: true, duplicateWarning: true },
      });
    });
    const karim = await person(t, { firstName: 'Karim', phone: '+8801312345678', phoneVerified: true });
    const { requestId: karims } = await karim.as.mutation(api.requests.create, requestArgs(where));
    const view = await volunteer.as.query(api.volunteers.getRequest, { requestId: karims });
    expect(view.duplicates.find((d) => d.requestId === requestId)?.familyFirstName).toBeNull();
    const amina = await family(t);
    await amina.as.mutation(api.requests.claimFamilyPost, { requestId });
    const after = await volunteer.as.query(api.volunteers.getRequest, { requestId: karims });
    expect(after.duplicates.find((d) => d.requestId === requestId)?.familyFirstName).toBe('Amina');
  });

  it('a volunteer deleting their account leaves the family’s post open, and its donors keep the family’s number', async () => {
    const { t, where, volunteer, requestId } = await scene();
    const nasrin = await signUp(t, where, 'Nasrin');
    await t.mutation(internal.matching.startRequest, { requestId });
    await accept(nasrin.as, requestId, 'post-tap-0501');
    // The volunteer's own request closes as usual.
    const { requestId: own } = await volunteer.as.mutation(api.requests.create, requestArgs(where));

    await volunteer.as.mutation(api.profiles.requestDeletion, { confirmWord: 'DELETE' });
    expect((await requestOf(t, own))?.status).toBe('closed');
    expect((await requestOf(t, requestId))?.status).toBe('covered');
    expect((await nasrin.as.query(api.responses.getForDonor, { requestId })).requester?.phone).toBe(FAMILY_PHONE);
    // The family can still take it over.
    const amina = await family(t);
    expect(await amina.as.query(api.requests.familyPosts, {})).toHaveLength(1);
  });
});
