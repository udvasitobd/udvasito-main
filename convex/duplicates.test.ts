/**
 * Duplicate requests (F-208, F-707, Q-076): `requests.checkDuplicate` before posting, the anonymised `/r/<slug>`
 * (`requests.publicView`) and `requests.merge` on a volunteer's board — access, the feature switches, practice-area
 * isolation, and what a merge does to donors, contact details, bags and alerts.
 */
import { describe, expect, it, vi } from 'vitest';

import { api } from './_generated/api';
import type { Doc, Id } from './_generated/dataModel';
import { readAppError } from './_lib/errors';
import { defaultSettings } from './rules/settings';
import {
  approvedVolunteer,
  donor,
  insertPlaces,
  insertProfile,
  makeT,
  pushesTo,
  setupMatching,
  signIn,
  withPushToken,
  type ProfileOverrides,
  type T,
} from './test.setup';

const HOUR = 60 * 60 * 1000;
type Where = Awaited<ReturnType<typeof insertPlaces>>;

async function codeOf(promise: Promise<unknown>): Promise<string | null> {
  try {
    await promise;
    return null;
  } catch (error) {
    return readAppError(error)?.code ?? `non-app error: ${String(error)}`;
  }
}

const setSetting = (t: T, key: string, value: unknown) =>
  t.run(async (ctx) => {
    const row = await ctx.db
      .query('settings')
      .withIndex('by_key', (q) => q.eq('key', key))
      .unique();
    if (row) await ctx.db.patch(row._id, { value });
    else await ctx.db.insert('settings', { key, value });
  });

const switchOn = (t: T, ...names: (keyof ReturnType<typeof defaultSettings>['features'])[]) =>
  setSetting(t, 'features', { ...defaultSettings().features, ...Object.fromEntries(names.map((n) => [n, true])) });

let people = 0;
async function member(t: T, overrides: ProfileOverrides = {}) {
  people += 1;
  const { as, userId } = await signIn(t, `person${people}@example.com`);
  const profileId = await insertProfile(t, userId, overrides);
  return { as, profileId };
}

async function hospital(t: T, where: Where, overrides: Partial<Doc<'hospitals'>> = {}) {
  return t.run((ctx) =>
    ctx.db.insert('hospitals', {
      nameEn: 'Chattogram Medical College Hospital',
      nameBn: 'চট্টগ্রাম মেডিকেল কলেজ হাসপাতাল',
      aliases: ['CMCH'],
      searchText: 'chattogram medical college hospital cmch',
      type: 'hospital',
      divisionId: where.divisionId,
      districtId: where.districtId,
      upazilaId: where.upazilaId,
      lat: 22.359812,
      lng: 91.830634,
      active: true,
      isDemo: false,
      ...overrides,
    }),
  );
}

let slugs = 0;
async function request(
  t: T,
  requesterId: Id<'profiles'>,
  where: Where,
  overrides: Partial<Doc<'requests'>> = {},
): Promise<Id<'requests'>> {
  slugs += 1;
  return t.run((ctx) =>
    ctx.db.insert('requests', {
      requesterId,
      source: 'form',
      clientId: `dup-${slugs}`,
      bloodGroup: 'B+',
      component: 'whole_blood',
      isDengue: false,
      unitsNeeded: 2,
      unitsConfirmed: 0,
      divisionId: where.divisionId,
      districtId: where.districtId,
      upazilaId: where.upazilaId,
      placeText: 'Ward 5, call 01712345678',
      approxLat: 22.35,
      approxLng: 91.83,
      neededBy: Date.now() + 2 * HOUR,
      urgency: 'now',
      patientName: 'Amina Begum',
      contactPhone: '+8801712345678',
      contactPhoneVerified: false,
      lang: 'bn',
      publicSlug: `slug${String(slugs).padStart(6, '0')}`,
      status: 'live',
      wave: 1,
      volunteerShownIds: [],
      fallbackShown: false,
      zeroEligibleAtPublish: false,
      verifiedBadge: false,
      slipStatus: 'none',
      revealsFrozen: false,
      hiddenByModerator: false,
      aiAssisted: false,
      isDemo: false,
      ...overrides,
    }),
  );
}

const slugOf = (t: T, requestId: Id<'requests'>) => t.run(async (ctx) => (await ctx.db.get(requestId))!.publicSlug);

describe('requests.checkDuplicate (F-208)', () => {
  it('needs a signed-in member', async () => {
    const t = makeT();
    const where = await insertPlaces(t);
    expect(await codeOf(t.query(api.requests.checkDuplicate, { bloodGroup: 'B+', upazilaId: where.upazilaId }))).toBe(
      'ERR_UNAUTHENTICATED',
    );
  });

  it('finds nothing while the switch is off', async () => {
    const t = makeT();
    const where = await insertPlaces(t);
    const other = await member(t);
    const me = await member(t);
    const hospitalId = await hospital(t, where);
    await request(t, other.profileId, where, { hospitalId });
    expect(
      await me.as.query(api.requests.checkDuplicate, { bloodGroup: 'B+', hospitalId, upazilaId: where.upazilaId }),
    ).toEqual({});
  });

  it("names the newest same-group request at the hospital; someone else's has no id (Q-076)", async () => {
    const t = makeT();
    const where = await insertPlaces(t);
    await switchOn(t, 'duplicateWarning');
    const other = await member(t);
    const me = await member(t);
    const hospitalId = await hospital(t, where);
    await request(t, other.profileId, where, { hospitalId });
    const newest = await request(t, other.profileId, where, { hospitalId, status: 'covered' });
    const out = await me.as.query(api.requests.checkDuplicate, {
      bloodGroup: 'B+',
      hospitalId,
      upazilaId: where.upazilaId,
    });
    expect(out).toEqual({
      match: {
        slug: await slugOf(t, newest),
        hospitalName: { en: 'Chattogram Medical College Hospital', bn: 'চট্টগ্রাম মেডিকেল কলেজ হাসপাতাল' },
        createdAt: expect.any(Number),
      },
    });
    expect(JSON.stringify(out)).not.toMatch(/Amina|01712345678|Ward/);
  });

  it('my own request carries its id', async () => {
    const t = makeT();
    const where = await insertPlaces(t);
    await switchOn(t, 'duplicateWarning');
    const me = await member(t);
    const mine = await request(t, me.profileId, where);
    const out = await me.as.query(api.requests.checkDuplicate, { bloodGroup: 'B+', upazilaId: where.upazilaId });
    expect(out.match?.requestId).toBe(mine);
    expect(out.match?.hospitalName).toEqual({ en: 'Kotwali', bn: 'কোতোয়ালী' }); // the thana, never the typed place
  });

  it('skips other groups, other places, closed, hidden, too old and practice requests; never "Not sure"', async () => {
    const t = makeT();
    const where = await insertPlaces(t);
    await switchOn(t, 'duplicateWarning');
    const other = await member(t);
    const me = await member(t);
    const hospitalId = await hospital(t, where);
    const elsewhere = await hospital(t, where, { nameEn: 'Max Hospital', nameBn: 'ম্যাক্স হাসপাতাল' });
    await request(t, other.profileId, where, { hospitalId, bloodGroup: 'A+' });
    await request(t, other.profileId, where, { hospitalId: elsewhere });
    await request(t, other.profileId, where, { hospitalId, status: 'closed', closeReason: 'fulfilled' });
    await request(t, other.profileId, where, { hospitalId, hiddenByModerator: true });
    await request(t, other.profileId, where, { hospitalId, isDemo: true });
    await request(t, other.profileId, where, { bloodGroup: 'not_sure' });
    const check = (bloodGroup: 'B+' | 'not_sure', withHospital = true) =>
      me.as.query(api.requests.checkDuplicate, {
        bloodGroup,
        upazilaId: where.upazilaId,
        ...(withHospital ? { hospitalId } : {}),
      });
    expect(await check('B+')).toEqual({});
    expect(await check('not_sure', false)).toEqual({});
  });

  it('S-31: a request older than the window is not "already posted"', async () => {
    vi.useFakeTimers();
    try {
      const t = makeT();
      const where = await insertPlaces(t);
      await switchOn(t, 'duplicateWarning');
      const other = await member(t);
      const me = await member(t);
      await request(t, other.profileId, where);
      const check = () => me.as.query(api.requests.checkDuplicate, { bloodGroup: 'B+', upazilaId: where.upazilaId });
      vi.advanceTimersByTime(24 * HOUR + 1000);
      expect(await check()).toEqual({});
      await setSetting(t, 'duplicateWindowHours', 48);
      expect((await check()).match).toBeDefined();
    } finally {
      vi.useRealTimers();
    }
  });

  it('without a hospital, finds the request in my thana however many are open in other thanas', async () => {
    const { t, where } = await setupMatching();
    await switchOn(t, 'duplicateWarning');
    const other = await member(t);
    const me = await member(t);
    const mine = await request(t, other.profileId, where);
    for (let i = 0; i < 51; i += 1) await request(t, other.profileId, where, { upazilaId: where.panchlaish });
    const out = await me.as.query(api.requests.checkDuplicate, { bloodGroup: 'B+', upazilaId: where.upazilaId });
    expect(out.match?.slug).toBe(await slugOf(t, mine));
  });

  it('practice accounts see only practice requests', async () => {
    const t = makeT();
    const where = await insertPlaces(t);
    await switchOn(t, 'duplicateWarning');
    const real = await member(t);
    const practice = await member(t, { isDemo: true });
    await request(t, real.profileId, where);
    expect(
      await practice.as.query(api.requests.checkDuplicate, { bloodGroup: 'B+', upazilaId: where.upazilaId }),
    ).toEqual({});
    await request(t, practice.profileId, where, { isDemo: true });
    expect(
      (await practice.as.query(api.requests.checkDuplicate, { bloodGroup: 'B+', upazilaId: where.upazilaId })).match,
    ).toBeDefined();
  });
});

describe('requests.publicView (SCR-P02)', () => {
  it('is not found while both switches are off, and for an unknown slug', async () => {
    const t = makeT();
    const where = await insertPlaces(t);
    const owner = await member(t);
    const id = await request(t, owner.profileId, where);
    expect(await codeOf(t.query(api.requests.publicView, { slug: await slugOf(t, id) }))).toBe('ERR_NOT_FOUND');
    await switchOn(t, 'sharedLinks');
    expect(await codeOf(t.query(api.requests.publicView, { slug: 'nope' }))).toBe('ERR_NOT_FOUND');
  });

  it('shows anyone the anonymised card — no names, no numbers, no typed place', async () => {
    const t = makeT();
    const where = await insertPlaces(t);
    await switchOn(t, 'duplicateWarning');
    const owner = await member(t);
    const hospitalId = await hospital(t, where);
    const id = await request(t, owner.profileId, where, { hospitalId, unitsConfirmed: 1 });
    const slug = await slugOf(t, id);
    const out = await t.query(api.requests.publicView, { slug });
    expect(out).toMatchObject({
      slug,
      bloodGroup: 'B+',
      component: 'whole_blood',
      unitsNeeded: 2,
      unitsConfirmed: 1,
      hospitalName: { en: 'Chattogram Medical College Hospital', bn: 'চট্টগ্রাম মেডিকেল কলেজ হাসপাতাল' },
      areaName: { en: 'Kotwali', bn: 'কোতোয়ালী' },
      status: 'live',
      lang: 'bn',
      practice: false,
    });
    expect(JSON.stringify(out)).not.toMatch(/Amina|Rahim|01712345678|Ward|requester|profile/i);
  });

  it('a hidden or practice request is not found by visitors; a practice account sees only practice ones', async () => {
    const t = makeT();
    const where = await insertPlaces(t);
    await switchOn(t, 'sharedLinks');
    await setSetting(t, 'demoAreaEnabled', true);
    const owner = await member(t);
    const hidden = await request(t, owner.profileId, where, { hiddenByModerator: true });
    const practiceRequest = await request(t, owner.profileId, where, { isDemo: true });
    const real = await request(t, owner.profileId, where);
    expect(await codeOf(t.query(api.requests.publicView, { slug: await slugOf(t, hidden) }))).toBe('ERR_NOT_FOUND');
    expect(await codeOf(t.query(api.requests.publicView, { slug: await slugOf(t, practiceRequest) }))).toBe(
      'ERR_NOT_FOUND',
    );
    const practice = await member(t, { isDemo: true, practiceId: 'P-7' });
    expect(
      (await practice.as.query(api.requests.publicView, { slug: await slugOf(t, practiceRequest) })).practice,
    ).toBe(true);
    expect(await codeOf(practice.as.query(api.requests.publicView, { slug: await slugOf(t, real) }))).toBe(
      'ERR_NOT_FOUND',
    );
    // With the practice area off, a practice account counts as signed out: it sees the real request.
    await setSetting(t, 'demoAreaEnabled', false);
    expect((await practice.as.query(api.requests.publicView, { slug: await slugOf(t, real) })).practice).toBe(false);
  });

  it('a merged request shows the one it joined', async () => {
    const t = makeT();
    const where = await insertPlaces(t);
    await switchOn(t, 'duplicateWarning');
    const owner = await member(t);
    const into = await request(t, owner.profileId, where, { unitsNeeded: 3 });
    const from = await request(t, owner.profileId, where, {
      status: 'closed',
      closeReason: 'merged',
      mergedIntoId: into,
    });
    const out = await t.query(api.requests.publicView, { slug: await slugOf(t, from) });
    expect(out.slug).toBe(await slugOf(t, into));
    expect(out.unitsNeeded).toBe(3);
  });
});

type Donor = Awaited<ReturnType<typeof donor>>;

/** A donor's answer on a request, as matching and a "yes" leave it. */
const answer = (t: T, requestId: Id<'requests'>, who: Donor, state: Doc<'responses'>['state']) =>
  t.run((ctx) =>
    ctx.db.insert('responses', {
      requestId,
      donorProfileId: who.donorProfileId,
      donorId: who.profileId,
      wave: 1,
      state,
      notifiedAt: Date.now() - HOUR,
      ...(state === 'confirmed' || state === 'standby' ? { acceptedAt: Date.now(), confirmedAt: Date.now() } : {}),
      callMode: 'mutual',
      isDemo: false,
    }),
  );

const answersOn = (t: T, requestId: Id<'requests'>) =>
  t.run((ctx) =>
    ctx.db
      .query('responses')
      .withIndex('by_request_state', (q) => q.eq('requestId', requestId))
      .collect(),
  );

const notificationsOf = (t: T, template: string) =>
  t.run(async (ctx) => (await ctx.db.query('notifications').collect()).filter((n) => n.template === template));

const revealsOn = (t: T, requestId: Id<'requests'>) =>
  t.run((ctx) =>
    ctx.db
      .query('contactReveals')
      .withIndex('by_request', (q) => q.eq('requestId', requestId))
      .collect(),
  );

/** Two open B+ requests at one hospital from two families, a volunteer whose board covers them, the switch on. */
async function mergeSetup() {
  const { t, where } = await setupMatching();
  await switchOn(t, 'duplicateWarning');
  const hospitalId = await hospital(t, where);
  const familyA = await member(t, { firstName: 'Karim' });
  const familyB = await member(t, { firstName: 'Salma', language: 'bn' });
  const from = await request(t, familyA.profileId, where, { hospitalId, isDengue: true, unitsNeeded: 3 });
  const into = await request(t, familyB.profileId, where, { hospitalId, unitsNeeded: 1, lang: 'en' });
  const volunteer = await approvedVolunteer(t, where);
  return { t, where, hospitalId, familyA, familyB, from, into, volunteer };
}

describe('requests.merge (F-707, Q-076)', () => {
  it('needs a volunteer or an admin, the switch on, and both requests on their board', async () => {
    const { t, where, familyA, from, into, volunteer } = await mergeSetup();
    const args = { fromId: from, intoId: into };
    expect(await codeOf(t.mutation(api.requests.merge, args))).toBe('ERR_UNAUTHENTICATED');
    expect(await codeOf(familyA.as.mutation(api.requests.merge, args))).toBe('ERR_FORBIDDEN');
    const elsewhere = await approvedVolunteer(t, where, {
      volunteer: { upazilaIds: [], districtIds: [where.otherDistrict] },
    });
    expect(await codeOf(elsewhere.as.mutation(api.requests.merge, args))).toBe('ERR_NOT_FOUND');
    await switchOn(t);
    expect(await codeOf(volunteer.as.mutation(api.requests.merge, args))).toBe('ERR_NOT_FOUND');
  });

  it('refuses the same request, a different request, the practice area and a closed request', async () => {
    const { t, where, hospitalId, familyA, from, into, volunteer } = await mergeSetup();
    const merge = (fromId: Id<'requests'>, intoId: Id<'requests'>) =>
      codeOf(volunteer.as.mutation(api.requests.merge, { fromId, intoId }));
    expect(await merge(into, into)).toBe('ERR_FORBIDDEN');
    const platelets = await request(t, familyA.profileId, where, { hospitalId, component: 'platelets' });
    expect(await merge(platelets, into)).toBe('ERR_FORBIDDEN');
    const otherGroup = await request(t, familyA.profileId, where, { hospitalId, bloodGroup: 'A+' });
    expect(await merge(otherGroup, into)).toBe('ERR_FORBIDDEN');
    const practice = await request(t, familyA.profileId, where, { hospitalId, isDemo: true });
    expect(await merge(practice, into)).toBe('ERR_NOT_FOUND');
    await t.run((ctx) => ctx.db.patch(from, { status: 'closed', closeReason: 'fulfilled' }));
    expect(await merge(from, into)).toBe('ERR_REQUEST_CLOSED');
    expect(await answersOn(t, into)).toEqual([]);
  });

  it("moves the donors' answers, shares contact details with the other family and tells both families", async () => {
    const { t, where, familyA, familyB, from, into, volunteer } = await mergeSetup();
    const onlyFrom = await donor(t, where);
    const strongerHere = await donor(t, where);
    const strongerThere = await donor(t, where);
    const waiting = await donor(t, where);
    await answer(t, from, onlyFrom, 'confirmed');
    await answer(t, from, strongerHere, 'notified');
    await answer(t, into, strongerHere, 'confirmed');
    await answer(t, from, strongerThere, 'standby');
    await answer(t, into, strongerThere, 'declined');
    await answer(t, from, waiting, 'opened');
    await withPushToken(t, familyB.profileId);

    await volunteer.as.mutation(api.requests.merge, { fromId: from, intoId: into });

    expect(await t.run((ctx) => ctx.db.get(from))).toMatchObject({
      status: 'closed',
      closeReason: 'merged',
      mergedIntoId: into,
    });
    expect(await answersOn(t, from)).toEqual([]);
    const moved = await answersOn(t, into);
    const statesOf = (who: Donor) => moved.filter((r) => r.donorProfileId === who.donorProfileId).map((r) => r.state);
    expect(statesOf(onlyFrom)).toEqual(['confirmed']);
    expect(statesOf(strongerHere)).toEqual(['confirmed']); // the weaker answer on the other request was removed
    expect(statesOf(strongerThere)).toEqual(['confirmed']); // standby beat "declined", moved, then moved up (3 bags)
    expect(statesOf(waiting)).toEqual(['opened']);

    // The request that stays needs the larger number of bags, platelets for dengue, and counts the moved donors.
    expect(await t.run((ctx) => ctx.db.get(into))).toMatchObject({
      unitsNeeded: 3,
      unitsConfirmed: 3,
      isDengue: true,
      status: 'covered',
    });

    // The moved confirmed donor and the family that stays have each other's numbers, as after a "yes".
    const reveals = await revealsOn(t, into);
    expect(reveals.some((r) => r.viewerId === familyB.profileId && r.subjectId === onlyFrom.profileId)).toBe(true);
    expect(reveals.some((r) => r.viewerId === onlyFrom.profileId && r.subjectId === familyB.profileId)).toBe(true);
    const ntf04 = await notificationsOf(t, 'NTF-04');
    expect(ntf04.length).toBeGreaterThan(0);
    expect(ntf04.every((n) => n.recipientId === familyB.profileId && n.requestId === into)).toBe(true);

    // Nobody hears "no longer needed"; each family hears its side of the merge (NTF-19), in its language.
    expect(await notificationsOf(t, 'NTF-09')).toEqual([]);
    expect((await notificationsOf(t, 'NTF-19')).map((n) => [n.recipientId, n.requestId])).toEqual([
      [familyA.profileId, from],
      [familyB.profileId, into],
    ]);
    const pushes = await pushesTo(t, familyB.profileId);
    const joined = pushes.find((p) => p.title === 'আপনার রোগীর আরেকটি অনুরোধ আপনারটির সঙ্গে যুক্ত হয়েছে');
    expect(joined?.body).toBe(
      'সেখানে সাড়া দেওয়া রক্তদাতারা এখন চট্টগ্রাম মেডিকেল কলেজ হাসপাতাল-এ আপনার B+ অনুরোধে সাহায্য করছেন।',
    );
    expect(joined?.data).toMatchObject({ url: `/request/${into}` });

    const events = await t.run((ctx) => ctx.db.query('events').collect());
    expect(events.find((e) => e.name === 'requests_merged')).toMatchObject({
      requestId: into,
      props: { moved: 3, removed: 2, sameFamily: false },
    });
    expect(events.find((e) => e.name === 'request_closed' && e.requestId === from)?.props).toEqual({
      reason: 'merged',
    });
    const audit = await t.run((ctx) => ctx.db.query('auditLog').collect());
    expect(audit.find((a) => a.action === 'requests_merged')).toMatchObject({
      actorId: volunteer.profileId,
      targetType: 'request',
      targetId: into,
      meta: { fromId: from },
      isDemo: false,
    });
    // A merged request asks nobody "Did the donation happen?".
    const jobs = await t.run((ctx) => ctx.db.system.query('_scheduled_functions').collect());
    expect(jobs.some((j) => j.name.includes('confirmationPrompt'))).toBe(false);
  });

  it('one family that posted both hears once and keeps a number it was already shown (S-23)', async () => {
    const { t, where, hospitalId, familyA, volunteer } = await mergeSetup();
    await setSetting(t, 'revealsPerRequesterPerDay', 1);
    const from = await request(t, familyA.profileId, where, { hospitalId });
    const into = await request(t, familyA.profileId, where, { hospitalId });
    const nadia = await donor(t, where);
    await answer(t, from, nadia, 'confirmed');
    await t.run((ctx) =>
      ctx.db.insert('contactReveals', {
        requestId: from,
        viewerId: familyA.profileId,
        subjectId: nadia.profileId,
        subjectRole: 'donor',
        reason: 'confirmed_slot',
        expiresAt: Date.now() + 24 * HOUR,
        isDemo: false,
      }),
    );

    await volunteer.as.mutation(api.requests.merge, { fromId: from, intoId: into });

    const reveals = await revealsOn(t, into);
    expect(reveals.some((r) => r.viewerId === familyA.profileId && r.subjectId === nadia.profileId)).toBe(true);
    expect(await notificationsOf(t, 'NTF-04')).toEqual([]);
    expect((await notificationsOf(t, 'NTF-19')).map((n) => [n.recipientId, n.requestId])).toEqual([
      [familyA.profileId, into],
    ]);
  });

  it('a covered request that needs more bags after the merge searches on', async () => {
    const { t, where, hospitalId, familyA, familyB, volunteer } = await mergeSetup();
    const from = await request(t, familyA.profileId, where, { hospitalId, unitsNeeded: 2 });
    const into = await request(t, familyB.profileId, where, {
      hospitalId,
      unitsNeeded: 1,
      unitsConfirmed: 1,
      status: 'covered',
    });
    await answer(t, into, await donor(t, where), 'confirmed');
    await volunteer.as.mutation(api.requests.merge, { fromId: from, intoId: into });
    expect(await t.run((ctx) => ctx.db.get(into))).toMatchObject({ status: 'live', unitsNeeded: 2, unitsConfirmed: 1 });
    const jobs = await t.run((ctx) => ctx.db.system.query('_scheduled_functions').collect());
    expect(
      jobs.some((j) => j.name.includes('runWave') && (j.args[0] as { requestId?: string }).requestId === into),
    ).toBe(true);
  });

  it('a donor’s “Yes, I donated” on the answer the merge removes goes to the answer kept (Q-083)', async () => {
    const { t, where, from, into, volunteer } = await mergeSetup();
    const both = await donor(t, where);
    const gave = await answer(t, from, both, 'confirmed');
    await answer(t, into, both, 'confirmed');
    await t.run((ctx) =>
      ctx.db.patch(gave, { outcomeDonor: 'donated', outcomeDonorAt: Date.now(), donatedOn: '2026-11-29' }),
    );

    await volunteer.as.mutation(api.requests.merge, { fromId: from, intoId: into });

    const kept = (await answersOn(t, into)).filter((r) => r.donorProfileId === both.donorProfileId);
    expect(kept).toHaveLength(1);
    expect(kept[0]).toMatchObject({ state: 'confirmed', outcomeDonor: 'donated', donatedOn: '2026-11-29' });
    expect(await t.run((ctx) => ctx.db.get(gave))).toBeNull();
  });
});

describe('requests.merge — who may join the other request', () => {
  it('a donor blocked either way with the other family, or frozen, stays and hears "no longer needed"', async () => {
    const { t, where, familyB, from, into, volunteer } = await mergeSetup();
    const blockedByFamily = await donor(t, where);
    const blockingFamily = await donor(t, where);
    const frozen = await donor(t, where, { profile: { status: 'frozen' } });
    const joins = await donor(t, where);
    await answer(t, from, blockedByFamily, 'confirmed');
    await answer(t, from, blockingFamily, 'opened');
    await answer(t, from, frozen, 'confirmed');
    await answer(t, from, joins, 'confirmed');
    await t.run(async (ctx) => {
      await ctx.db.insert('blocks', { blockerId: familyB.profileId, blockedId: blockedByFamily.profileId });
      await ctx.db.insert('blocks', { blockerId: blockingFamily.profileId, blockedId: familyB.profileId });
    });

    await volunteer.as.mutation(api.requests.merge, { fromId: from, intoId: into });

    const stayed = [blockedByFamily, blockingFamily, frozen].map((d) => d.profileId).sort();
    expect((await answersOn(t, from)).map((r) => r.donorId).sort()).toEqual(stayed);
    expect((await answersOn(t, into)).map((r) => r.donorId)).toEqual([joins.profileId]);
    // Nobody who stayed is shown to the other family, or shown its number.
    const reveals = await revealsOn(t, into);
    expect(reveals.length).toBeGreaterThan(0);
    expect(reveals.every((r) => r.viewerId === joins.profileId || r.subjectId === joins.profileId)).toBe(true);
    expect(await notificationsOf(t, 'NTF-04')).toHaveLength(1);
    const ntf09 = await notificationsOf(t, 'NTF-09');
    expect(ntf09.map((n) => n.recipientId).sort()).toEqual(stayed);
    expect(ntf09.every((n) => n.requestId === from)).toBe(true);
  });

  it('the family whose request closed hears the thana, never the place the other family typed', async () => {
    const { t, where, familyA, familyB, volunteer } = await mergeSetup();
    const from = await request(t, familyA.profileId, where, { placeText: 'Bed 4, Karim house' });
    const into = await request(t, familyB.profileId, where, { placeText: 'Rahim house, Road 5' });
    await withPushToken(t, familyA.profileId);
    await volunteer.as.mutation(api.requests.merge, { fromId: from, intoId: into });
    const told = (await pushesTo(t, familyA.profileId)).find((p) => p.title === 'Your request was joined with another');
    expect(told?.body).toBe(
      'A volunteer found another B+ request at Kotwali for the same patient. Donors are now gathered there.',
    );
  });
});

describe('after a merge', () => {
  it("another family's merged request leads to the one it joined by its public link only", async () => {
    const { t, familyA, familyB, from, into, volunteer } = await mergeSetup();
    await volunteer.as.mutation(api.requests.merge, { fromId: from, intoId: into });
    const view = await familyA.as.query(api.requests.getForOwner, { requestId: from });
    expect(view.request.closeReason).toBe('merged');
    expect(view.mergedInto).toEqual({ requestId: null, slug: await slugOf(t, into) });
    expect((await familyB.as.query(api.requests.getForOwner, { requestId: into })).mergedInto).toBeNull();
    // With both public-link switches off there is no link to follow.
    await switchOn(t);
    expect((await familyA.as.query(api.requests.getForOwner, { requestId: from })).mergedInto).toBeNull();
  });

  it("the family's own merged request leads to the other by id", async () => {
    const { t, where, hospitalId, familyA, volunteer } = await mergeSetup();
    const from = await request(t, familyA.profileId, where, { hospitalId });
    const into = await request(t, familyA.profileId, where, { hospitalId });
    await volunteer.as.mutation(api.requests.merge, { fromId: from, intoId: into });
    await switchOn(t);
    expect((await familyA.as.query(api.requests.getForOwner, { requestId: from })).mergedInto).toEqual({
      requestId: into,
      slug: null,
    });
  });

  it('a donor opening the old alert sees the request their answer moved to', async () => {
    const { t, where, from, into, volunteer } = await mergeSetup();
    const { as, userId } = await signIn(t, 'nadia@example.com');
    const nadia = await donor(t, where, { authUserId: userId });
    await answer(t, from, nadia, 'opened');
    await volunteer.as.mutation(api.requests.merge, { fromId: from, intoId: into });
    const view = await as.query(api.responses.getForDonor, { requestId: from });
    expect(view.request.requestId).toBe(into);
  });

  it('the family whose request closed still sees the donors who said yes to it, with the number it was shown', async () => {
    const { t, where, familyA, from, into, volunteer } = await mergeSetup();
    const coming = await donor(t, where, { profile: { firstName: 'Rafi' } });
    await answer(t, from, coming, 'confirmed');
    await t.run((ctx) =>
      ctx.db.insert('contactReveals', {
        requestId: from,
        viewerId: familyA.profileId,
        subjectId: coming.profileId,
        subjectRole: 'donor',
        reason: 'confirmed_slot',
        expiresAt: Date.now() + 48 * HOUR,
        isDemo: false,
      }),
    );
    await volunteer.as.mutation(api.requests.merge, { fromId: from, intoId: into });
    expect((await answersOn(t, into)).find((r) => r.donorId === coming.profileId)?.mergedFromId).toBe(from);
    const view = await familyA.as.query(api.requests.getForOwner, { requestId: from });
    expect(view.confirmedDonors).toEqual([
      expect.objectContaining({
        profileId: coming.profileId,
        firstName: 'Rafi',
        phone: expect.stringMatching(/^\+88017/),
      }),
    ]);
  });

  it('opening an old alert from its push still counts as opened from the push', async () => {
    const { t, where, from, into, volunteer } = await mergeSetup();
    const { as, userId } = await signIn(t, 'tania@example.com');
    const tania = await donor(t, where, { authUserId: userId });
    await answer(t, from, tania, 'notified');
    const tapped = await t.run((ctx) =>
      ctx.db.insert('notifications', {
        recipientId: tania.profileId,
        template: 'NTF-01',
        requestId: from,
        channel: 'expo',
        status: 'sent',
        isDemo: false,
      }),
    );
    await volunteer.as.mutation(api.requests.merge, { fromId: from, intoId: into });
    await as.mutation(api.responses.markOpened, { requestId: from, notificationId: tapped });
    expect((await t.run((ctx) => ctx.db.get(tapped)))?.openedAt).toEqual(expect.any(Number));
    await as.mutation(api.responses.markOpened, { requestId: into, notificationId: tapped });
    expect((await answersOn(t, into)).find((r) => r.donorId === tania.profileId)?.state).toBe('opened');
    const events = await t.run((ctx) => ctx.db.query('events').collect());
    expect(events.find((e) => e.name === 'notification_opened')?.props).toMatchObject({ fromPush: true });
  });

  it('SCR-V03 lists the open requests that may be merged here — none while the switch is off', async () => {
    const { t, where, hospitalId, familyA, from, into, volunteer } = await mergeSetup();
    await request(t, familyA.profileId, where, { hospitalId, bloodGroup: 'A+' });
    const view = await volunteer.as.query(api.volunteers.getRequest, { requestId: into });
    expect(view.duplicates).toEqual([
      {
        requestId: from,
        createdAt: expect.any(Number),
        status: 'live',
        unitsNeeded: 3,
        unitsConfirmed: 0,
        patientName: 'Amina Begum',
        ward: null,
        familyFirstName: 'Karim',
      },
    ]);
    await switchOn(t);
    expect((await volunteer.as.query(api.volunteers.getRequest, { requestId: into })).duplicates).toEqual([]);
  });
});
