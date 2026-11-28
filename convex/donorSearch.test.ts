/**
 * Find donors for a request without seeing their numbers (story V10, F-705, SCR-V03 item 4, PRD §3.3, Q-048):
 * `volunteers.searchDonors` (no numbers, compatible groups, the donor's choices, 30 an hour, audit-logged),
 * `volunteers.askDonor` (NTF-02, wave 0, the normal flow after, 10 per request) and `volunteers.revealOptInDonor` 📞
 * (only donors who opted in, only with a reason, logged).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { api, internal } from './_generated/api';
import type { Id } from './_generated/dataModel';
import { readAppError } from './_lib/errors';
import {
  approvedVolunteer,
  donor,
  insertProfile,
  postRequest,
  pushesTo,
  setupMatching,
  signIn,
  withPushToken,
  type DonorOptions,
  type MatchPlaces,
  type T,
} from './test.setup';

const NOW = Date.UTC(2026, 10, 29, 4, 0); // 10:00 in Dhaka
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const PHONE = /\+?8801\d{9}|01\d{9}/;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});
afterEach(() => {
  vi.useRealTimers();
});

/** Search switches as SCR-V03 starts them for a whole-blood request. */
const defaults = { availableNow: true, eligibleNow: true, platelets: false };

async function errorOf(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    return readAppError(error)?.code;
  }
  return 'no error';
}

let named = 0;
/** A donor in Kotwali (B+, available, eligible) with a first name to find them by. */
async function person(t: T, where: MatchPlaces, options: DonorOptions = {}) {
  named += 1;
  const firstName = `Donor${named}`;
  const made = await donor(t, where, { ...options, profile: { firstName, ...options.profile } });
  return { ...made, firstName };
}

/** A B+ whole-blood request in Kotwali (Karim) whose search has not started yet, and a volunteer covering Kotwali. */
async function scene(overrides: Record<string, unknown> = {}) {
  const { t, where } = await setupMatching();
  const volunteer = await approvedVolunteer(t, where);
  const { requestId, as: family } = await postRequest(t, where, overrides);
  const requesterId = (await t.run((ctx) => ctx.db.get(requestId)))!.requesterId;
  return { t, where, volunteer, requestId, family, requesterId };
}

const search = (
  as: Awaited<ReturnType<typeof scene>>['volunteer']['as'],
  requestId: Id<'requests'>,
  options: Partial<typeof defaults> & {
    group?: 'B+' | 'O-' | 'A+';
    districtId?: Id<'places'>;
    upazilaId?: Id<'places'>;
  } = {},
) => as.mutation(api.volunteers.searchDonors, { requestId, ...defaults, ...options });

/** A settings row changed by an admin (the limits are read from settings at call time). */
const setSetting = (t: T, key: string, value: unknown) =>
  t.run(async (ctx) => {
    const row = await ctx.db
      .query('settings')
      .withIndex('by_key', (q) => q.eq('key', key))
      .unique();
    if (row) await ctx.db.patch(row._id, { value });
    else await ctx.db.insert('settings', { key, value });
  });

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

describe('volunteers.searchDonors', () => {
  it('lists compatible donors in the request’s thana — first name, group, area, last active — and never a number', async () => {
    const { t, where, volunteer, requestId } = await scene();
    const exact = await person(t, where);
    const compatible = await person(t, where, { bloodGroup: 'O-' });
    await person(t, where, { bloodGroup: 'A+' }); // can't give to B+
    await person(t, where, { upazilaId: where.panchlaish }); // another thana
    const results = await search(volunteer.as, requestId);

    expect(results.map((r) => r.firstName)).toEqual([exact.firstName, compatible.firstName]);
    expect(results[0]).toEqual({
      donorProfileId: exact.donorProfileId,
      firstName: exact.firstName,
      group: 'B+',
      areaName: { en: 'Kotwali', bn: 'কোতোয়ালী' },
      lastActive: NOW,
      eligible: true,
      alreadyNotified: false,
      canBeCalled: false,
      canAsk: true,
    });
    expect(JSON.stringify(results)).not.toMatch(PHONE);
  });

  it('filters: one group, the whole district, paused and not-yet-eligible donors, platelet donors', async () => {
    const { t, where, volunteer, requestId } = await scene();
    const kotwali = await person(t, where);
    const panchlaish = await person(t, where, { upazilaId: where.panchlaish });
    const oNeg = await person(t, where, { bloodGroup: 'O-' });
    const paused = await person(t, where, { availability: 'paused' });
    const recent = await person(t, where, {
      neverDonated: false,
      lastDonationDate: '2026-11-01',
      lastDonationType: 'whole_blood',
    });
    const platelets = await person(t, where, { plateletOptIn: true });
    const names = (rows: { firstName: string }[]) => rows.map((r) => r.firstName).sort();

    expect(names(await search(volunteer.as, requestId, { group: 'O-' }))).toEqual([oNeg.firstName]);
    expect(names(await search(volunteer.as, requestId, { group: 'A+' }))).toEqual([]); // not compatible
    expect(names(await search(volunteer.as, requestId, { districtId: where.districtId }))).toEqual(
      names([kotwali, panchlaish, oNeg, platelets]),
    );
    const everyone = await search(volunteer.as, requestId, { availableNow: false, eligibleNow: false });
    expect(names(everyone)).toEqual(names([kotwali, oNeg, paused, recent, platelets]));
    // Paused or not eligible yet: shown when asked for, never askable.
    for (const row of everyone.filter((r) => [paused.firstName, recent.firstName].includes(r.firstName)))
      expect(row.canAsk).toBe(false);
    expect(everyone.find((r) => r.firstName === recent.firstName)?.eligible).toBe(false);
    expect(names(await search(volunteer.as, requestId, { platelets: true }))).toEqual([platelets.firstName]);
  });

  it('never the family, the volunteer, a blocked donor or a hidden one; asked donors say so', async () => {
    const { t, where, volunteer, requestId, requesterId } = await scene();
    const blockedByFamily = await person(t, where);
    const blockedVolunteer = await person(t, where);
    await person(t, where, { hidden: true, live: false });
    await donor(t, where, { authUserId: 'unused', profile: { firstName: 'Self' } });
    await t.run(async (ctx) => {
      // The family and the volunteer are donors too.
      for (const [profileId, firstName] of [
        [requesterId, 'Family'],
        [volunteer.profileId, 'Volunteer'],
      ] as const) {
        const row = (await ctx.db.query('donorProfiles').collect()).find((d) => d.profileId !== profileId)!;
        await ctx.db.insert('donorProfiles', { ...withoutSystem(row), profileId });
        await ctx.db.patch(profileId, { firstName });
      }
      await ctx.db.insert('blocks', { blockerId: requesterId, blockedId: blockedByFamily.profileId });
      await ctx.db.insert('blocks', { blockerId: blockedVolunteer.profileId, blockedId: volunteer.profileId });
    });
    const shown = (await search(volunteer.as, requestId)).map((r) => r.firstName);
    expect(shown).toEqual(['Self']);

    // Wave 1 alerts every live donor here; they now show as asked and can't be asked again.
    await t.mutation(internal.matching.startRequest, { requestId });
    const [self] = await search(volunteer.as, requestId);
    expect(self).toMatchObject({ firstName: 'Self', alreadyNotified: true, canAsk: false });
  });

  it('each search is audit-logged; 30 an hour, then ERR_RATE_LIMITED', async () => {
    const { t, where, volunteer, requestId } = await scene();
    await person(t, where);
    for (let i = 0; i < 30; i++) await search(volunteer.as, requestId);
    expect(await errorOf(search(volunteer.as, requestId))).toBe('ERR_RATE_LIMITED');
    const audit = await t.run((ctx) => ctx.db.query('auditLog').collect());
    const searches = audit.filter((a) => a.action === 'volunteer_donor_search');
    expect(searches).toHaveLength(30);
    expect(searches[0]).toMatchObject({ actorId: volunteer.profileId, targetType: 'request', targetId: requestId });
    expect(JSON.stringify(searches)).not.toMatch(PHONE);
    vi.setSystemTime(NOW + HOUR + MINUTE);
    expect(await search(volunteer.as, requestId)).toHaveLength(1);
  });

  it('searches only the request’s own thana or its district, never another one (not a directory)', async () => {
    const { t, where, volunteer, requestId } = await scene();
    await person(t, where, { upazilaId: where.panchlaish });
    const far = await coxThana(t, where);
    await person(t, where, { districtId: where.otherDistrict, upazilaId: far });
    expect(await errorOf(search(volunteer.as, requestId, { upazilaId: where.panchlaish }))).toBe('ERR_FORBIDDEN');
    expect(await errorOf(search(volunteer.as, requestId, { upazilaId: far }))).toBe('ERR_FORBIDDEN');
    expect(await errorOf(search(volunteer.as, requestId, { districtId: where.otherDistrict }))).toBe('ERR_FORBIDDEN');
    expect(await search(volunteer.as, requestId, { upazilaId: where.upazilaId })).toEqual([]);
    expect(await search(volunteer.as, requestId, { districtId: where.districtId })).toHaveLength(1);
  });

  it('the hourly limit is the volunteerDonorSearchesPerHour setting', async () => {
    const { t, volunteer, requestId } = await scene();
    await setSetting(t, 'volunteerDonorSearchesPerHour', 2);
    await search(volunteer.as, requestId);
    await search(volunteer.as, requestId);
    expect(await errorOf(search(volunteer.as, requestId))).toBe('ERR_RATE_LIMITED');
  });

  it('only volunteers on the case: a member, another district, a closed request', async () => {
    const { t, where, volunteer, requestId, family } = await scene();
    const { as: member, userId } = await signIn(t, 'search-member@example.com');
    await insertProfile(t, userId, { phone: '+8801711111111' });
    expect(await errorOf(search(member, requestId))).toBe('ERR_FORBIDDEN');
    const elsewhere = await approvedVolunteer(t, where, {
      volunteer: { upazilaIds: [], districtIds: [where.otherDistrict] },
    });
    expect(await errorOf(search(elsewhere.as, requestId))).toBe('ERR_NOT_FOUND');
    await family.mutation(api.requests.close, { requestId, reason: 'not_needed' });
    expect(await errorOf(search(volunteer.as, requestId))).toBe('ERR_REQUEST_CLOSED');
  });
});

describe('volunteers.askDonor', () => {
  it('sends NTF-02 and a wave-0 response; the donor answers in the normal flow; asking twice does nothing', async () => {
    const { t, where, volunteer, requestId, family } = await scene();
    const { as: donorAs, userId } = await signIn(t, 'asked-donor@example.com');
    const asked = await donor(t, where, { authUserId: userId, profile: { firstName: 'Nasrin' } });
    await withPushToken(t, asked.profileId);

    await volunteer.as.mutation(api.volunteers.askDonor, { requestId, donorProfileId: asked.donorProfileId });
    await volunteer.as.mutation(api.volunteers.askDonor, { requestId, donorProfileId: asked.donorProfileId });
    const responses = await t.run((ctx) =>
      ctx.db
        .query('responses')
        .withIndex('by_request_donor', (q) => q.eq('requestId', requestId))
        .collect(),
    );
    expect(responses).toHaveLength(1);
    expect(responses[0]).toMatchObject({ wave: 0, viaVolunteerId: volunteer.profileId, state: 'notified' });
    const [push] = await pushesTo(t, asked.profileId);
    expect(push?.title).toBe('A volunteer asked you: B+ Whole blood · Max Hospital, Mehedibag');
    expect(push?.data).toMatchObject({ url: `/alerts/${requestId}` });
    expect(push?.body).not.toMatch(PHONE);

    // The volunteer sees whom they asked — by first name.
    const view = await volunteer.as.query(api.volunteers.getRequest, { requestId });
    expect(view.asked).toEqual([{ donorProfileId: asked.donorProfileId, firstName: 'Nasrin' }]);

    // The donor says yes as after any alert; the family sees them, the volunteer still gets no donor number.
    await donorAs.mutation(api.responses.accept, {
      requestId,
      clientId: 'ask-tap-0001',
      selfCheck: true,
      callMode: 'mutual',
    });
    const owner = await family.query(api.requests.getForOwner, { requestId });
    expect(JSON.stringify(owner)).toContain('Nasrin');
    const after = await volunteer.as.query(api.volunteers.getRequest, { requestId });
    expect(after.confirmedDonors).toEqual([{ firstName: 'Nasrin' }]);
    expect(JSON.stringify(after)).not.toContain(
      (await t.run((ctx) => ctx.db.get(asked.profileId)))!.phone.replace('+88', ''),
    );
    const events = await t.run((ctx) => ctx.db.query('events').collect());
    expect(events.filter((e) => e.name === 'volunteer_asked_donor')).toHaveLength(1);
  });

  it('the donor’s choices decide: paused, wrong group or blocked → ERR_NOT_ELIGIBLE', async () => {
    const { t, where, volunteer, requestId, requesterId } = await scene();
    const paused = await person(t, where, { availability: 'paused' });
    const wrongGroup = await person(t, where, { bloodGroup: 'A+' });
    const blocked = await person(t, where);
    await t.run((ctx) => ctx.db.insert('blocks', { blockerId: blocked.profileId, blockedId: requesterId }));
    for (const who of [paused, wrongGroup, blocked])
      expect(
        await errorOf(
          volunteer.as.mutation(api.volunteers.askDonor, { requestId, donorProfileId: who.donorProfileId }),
        ),
      ).toBe('ERR_NOT_ELIGIBLE');
    expect(await t.run((ctx) => ctx.db.query('responses').collect())).toEqual([]);
  });

  it('a donor the search could not show (another district) is "not available"; the limit is a setting', async () => {
    const { t, where, volunteer, requestId } = await scene();
    const far = await person(t, where, { districtId: where.otherDistrict, upazilaId: await coxThana(t, where) });
    expect(
      await errorOf(volunteer.as.mutation(api.volunteers.askDonor, { requestId, donorProfileId: far.donorProfileId })),
    ).toBe('ERR_NOT_ELIGIBLE');

    await setSetting(t, 'askDonorPerRequest', 1);
    const [first, second] = [await person(t, where), await person(t, where)];
    await volunteer.as.mutation(api.volunteers.askDonor, { requestId, donorProfileId: first.donorProfileId });
    expect(
      await errorOf(
        volunteer.as.mutation(api.volunteers.askDonor, { requestId, donorProfileId: second.donorProfileId }),
      ),
    ).toBe('ERR_RATE_LIMITED');
  });

  it('10 asks per request, from all volunteers together', async () => {
    const { t, where, volunteer, requestId } = await scene();
    const other = await approvedVolunteer(t, where);
    const donors = [];
    for (let i = 0; i < 11; i++) donors.push(await person(t, where));
    for (const [i, one] of donors.slice(0, 10).entries())
      await (i % 2 ? other : volunteer).as.mutation(api.volunteers.askDonor, {
        requestId,
        donorProfileId: one.donorProfileId,
      });
    expect(
      await errorOf(
        volunteer.as.mutation(api.volunteers.askDonor, { requestId, donorProfileId: donors[10]!.donorProfileId }),
      ),
    ).toBe('ERR_RATE_LIMITED');
  });
});

describe('volunteers.revealOptInDonor 📞', () => {
  it('only a donor who opted in, only with a reason; one reveal, one audit entry', async () => {
    const { t, where, volunteer, requestId } = await scene();
    const optedIn = await person(t, where, { volunteersMayCall: true });
    const notOptedIn = await person(t, where);
    const reveal = (donorProfileId: Id<'donorProfiles'>, reason: string) =>
      volunteer.as.mutation(api.volunteers.revealOptInDonor, { requestId, donorProfileId, reason });

    const [shown] = await search(volunteer.as, requestId, {});
    expect(shown).toMatchObject({ firstName: optedIn.firstName, canBeCalled: true });

    expect(await errorOf(reveal(notOptedIn.donorProfileId, 'Patient in ICU, nobody answered'))).toBe('ERR_FORBIDDEN');
    expect(await errorOf(reveal(optedIn.donorProfileId, 'ok'))).toBe('ERR_VALIDATION');
    const phone = (await t.run((ctx) => ctx.db.get(optedIn.profileId)))!.phone;
    expect(await reveal(optedIn.donorProfileId, '  Patient in ICU, nobody answered  ')).toEqual({ phone });
    expect(await reveal(optedIn.donorProfileId, 'Calling again to confirm')).toEqual({ phone });

    const reveals = await t.run((ctx) =>
      ctx.db
        .query('contactReveals')
        .withIndex('by_request', (q) => q.eq('requestId', requestId))
        .collect(),
    );
    expect(reveals).toEqual([
      expect.objectContaining({
        viewerId: volunteer.profileId,
        subjectId: optedIn.profileId,
        subjectRole: 'donor',
        reason: 'volunteer_optin_call',
        reasonText: 'Patient in ICU, nobody answered',
      }),
    ]);
    const audit = (await t.run((ctx) => ctx.db.query('auditLog').collect())).filter(
      (a) => a.action === 'volunteer_optin_revealed',
    );
    expect(audit).toHaveLength(1);
    expect(JSON.stringify(audit)).not.toContain(phone);
  });

  it('only a donor the search could show: not another district, not a group that cannot give', async () => {
    const { t, where, volunteer, requestId } = await scene();
    const far = await person(t, where, {
      districtId: where.otherDistrict,
      upazilaId: await coxThana(t, where),
      volunteersMayCall: true,
    });
    const wrongGroup = await person(t, where, { bloodGroup: 'A+', volunteersMayCall: true });
    for (const who of [far, wrongGroup])
      expect(
        await errorOf(
          volunteer.as.mutation(api.volunteers.revealOptInDonor, {
            requestId,
            donorProfileId: who.donorProfileId,
            reason: 'Patient in ICU, nobody answered',
          }),
        ),
      ).toBe('ERR_FORBIDDEN');
    expect(await t.run((ctx) => ctx.db.query('contactReveals').collect())).toEqual([]);
  });

  it('not across a block, not on a closed request', async () => {
    const { t, where, volunteer, requestId, family } = await scene();
    const blocking = await person(t, where, { volunteersMayCall: true });
    const optedIn = await person(t, where, { volunteersMayCall: true });
    await t.run((ctx) => ctx.db.insert('blocks', { blockerId: blocking.profileId, blockedId: volunteer.profileId }));
    const reveal = (donorProfileId: Id<'donorProfiles'>) =>
      volunteer.as.mutation(api.volunteers.revealOptInDonor, {
        requestId,
        donorProfileId,
        reason: 'Patient in ICU, nobody answered',
      });
    expect(await errorOf(reveal(blocking.donorProfileId))).toBe('ERR_BLOCKED');
    await family.mutation(api.requests.close, { requestId, reason: 'not_needed' });
    expect(await errorOf(reveal(optedIn.donorProfileId))).toBe('ERR_REQUEST_CLOSED');
  });
});

/** A document's fields without `_id` / `_creationTime`, to copy a row in a test. */
function withoutSystem<D extends { _id: unknown; _creationTime: unknown }>(row: D) {
  const { _id: _i, _creationTime: _c, ...rest } = row;
  return rest;
}
