/**
 * The map view and the shared trip (F-409, F-410, Q-096): who may see what, the numbers per thana, the consent, and
 * every way a trip ends — its position is deleted each time. Jobs run only when a test says so (fake timers).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { api, internal } from './_generated/api';
import type { Doc, Id } from './_generated/dataModel';
import { readAppError } from './_lib/errors';
import { defaultSettings } from './rules/settings';
import {
  donor,
  insertProfile,
  postRequest,
  setupMatching,
  signIn,
  type DonorOptions,
  type MatchPlaces,
  type T,
} from './test.setup';

const MIN = 60 * 1000;
const NOW = Date.UTC(2026, 11, 11, 4, 0); // 10:00 in Dhaka
/** The test hospital, about 1 km from Kotwali's centre. */
const HOSPITAL = { lat: 22.359812, lng: 91.830634 };
/** About 1.1 km south of the hospital. */
const ON_THE_WAY = { lat: 22.350123, lng: 91.830456 };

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

const setFeatures = (t: T, on: Partial<ReturnType<typeof defaultSettings>['features']>) =>
  t.run(async (ctx) => {
    const value = { ...defaultSettings().features, ...on };
    const row = await ctx.db
      .query('settings')
      .withIndex('by_key', (q) => q.eq('key', 'features'))
      .unique();
    if (row) await ctx.db.patch(row._id, { value });
    else await ctx.db.insert('settings', { key: 'features', value });
  });

const setting = (t: T, key: string, value: unknown) => t.run((ctx) => ctx.db.insert('settings', { key, value }));

const hospital = (t: T, where: MatchPlaces) =>
  t.run((ctx) =>
    ctx.db.insert('hospitals', {
      nameEn: 'Chattogram Medical College Hospital',
      nameBn: 'চট্টগ্রাম মেডিকেল কলেজ হাসপাতাল',
      aliases: ['CMCH'],
      searchText: 'chattogram medical college hospital cmch',
      type: 'hospital',
      divisionId: where.divisionId,
      districtId: where.districtId,
      upazilaId: where.upazilaId,
      ...HOSPITAL,
      active: true,
      isDemo: false,
    }),
  );

let people = 0;
async function signedInDonor(t: T, where: MatchPlaces, options: DonorOptions = {}) {
  people += 1;
  const { as, userId } = await signIn(t, `map-donor${people}@example.com`);
  const ids = await donor(t, where, { authUserId: userId, ...options });
  return { as, ...ids };
}
type Person = Awaited<ReturnType<typeof signedInDonor>>;

const respond = (
  t: T,
  requestId: Id<'requests'>,
  who: Pick<Person, 'profileId' | 'donorProfileId'>,
  state: Doc<'responses'>['state'] = 'confirmed',
) =>
  t.run((ctx) =>
    ctx.db.insert('responses', {
      requestId,
      donorProfileId: who.donorProfileId,
      donorId: who.profileId,
      wave: 1,
      state,
      notifiedAt: Date.now(),
      ...(state === 'confirmed' ? { acceptedAt: Date.now(), confirmedAt: Date.now() } : {}),
      callMode: 'mutual',
      isDemo: false,
    }),
  );

const tripRows = (t: T) => t.run((ctx) => ctx.db.query('trips').collect());
const endReasons = (t: T) =>
  t.run(async (ctx) =>
    (await ctx.db.query('events').collect()).filter((e) => e.name === 'trip_ended').map((e) => e.props?.reason),
  );

/** Karim's live B+ request at the listed hospital, both switches on, and Nasrin who said yes. */
async function scene(overrides: Record<string, unknown> = {}) {
  const { t, where } = await setupMatching();
  await setFeatures(t, { mapView: true, liveTrip: true });
  const hospitalId = await hospital(t, where);
  const { requestId, as: family } = await postRequest(t, where, { hospitalId, placeText: undefined, ...overrides });
  const nasrin = await signedInDonor(t, where, { profile: { firstName: 'Nasrin' } });
  const responseId = await respond(t, requestId, nasrin);
  const familyId = (await t.run((ctx) => ctx.db.get(requestId)))!.requesterId;
  return { t, where, hospitalId, requestId, family, familyId, nasrin, responseId };
}

const start = (who: Person, requestId: Id<'requests'>, consent = true) =>
  who.as.mutation(api.trips.start, { requestId, ...(consent ? { consent: true as const } : {}), lang: 'en' });

describe('maps.ready', () => {
  it("is the owner's own open request only, and only with the switch on", async () => {
    const { t, requestId, family, nasrin } = await scene();
    const ask = { requestId };
    expect(await codeOf(t.query(api.maps.ready, ask))).toBe('ERR_UNAUTHENTICATED');
    expect(await codeOf(nasrin.as.query(api.maps.ready, ask))).toBe('ERR_NOT_FOUND');
    expect(await codeOf(family.query(api.maps.ready, ask))).toBeNull();
    await setFeatures(t, { liveTrip: true });
    expect(await codeOf(family.query(api.maps.ready, ask))).toBe('ERR_NOT_FOUND');
    await setFeatures(t, { mapView: true });
    await family.mutation(api.requests.close, { requestId, reason: 'not_needed' });
    expect(await family.query(api.maps.ready, ask)).toBeNull();
    expect(await family.query(api.maps.donors, ask)).toBeNull();
    expect(await nasrin.as.query(api.maps.forDonor, ask)).toBeNull();
  });

  it('counts ready donors per thana, nearest first, and gives no number below S-41', async () => {
    const { t, where, requestId, family, familyId } = await scene();
    // Kotwali: three are ready (one was asked and has not answered) — the rest, with Nasrin who said yes, are not.
    await donor(t, where);
    await donor(t, where);
    await respond(t, requestId, await donor(t, where), 'opened');
    await respond(t, requestId, await donor(t, where), 'declined');
    await donor(t, where, { availability: 'paused' });
    await donor(t, where, { hidden: true, live: false });
    await donor(t, where, { bloodGroup: 'O-' }); // could give in an emergency, but only the exact group is counted
    await donor(t, where, { neverDonated: false, lastDonationDate: '2026-12-01', lastDonationType: 'whole_blood' });
    const blocker = await donor(t, where);
    await t.run((ctx) => ctx.db.insert('blocks', { blockerId: blocker.profileId, blockedId: familyId }));
    // Panchlaish: two — too few to show.
    await donor(t, where, { upazilaId: where.panchlaish });
    await donor(t, where, { upazilaId: where.panchlaish });
    await donor(t, where, { isDemo: true });

    const map = (await family.query(api.maps.ready, { requestId }))!;
    expect(map).toMatchObject({ searching: true, notSure: false, fewerThan: 3, practice: false });
    expect(map.place).toMatchObject({ kind: 'hospital', ...HOSPITAL });
    expect(map.place.name.en).toBe('Chattogram Medical College Hospital');
    expect(map.areas.map((a) => [a.name.en, a.count])).toEqual([
      ['Kotwali', 3],
      ['Panchlaish', null],
    ]);
    const text = JSON.stringify(map);
    expect(text).not.toMatch(/88017|firstName|Nasrin|profile/i);
  });

  it('counts nobody for "not sure" or once the request is covered', async () => {
    const unsure = await scene({ bloodGroup: 'not_sure' });
    expect(await unsure.family.query(api.maps.ready, { requestId: unsure.requestId })).toMatchObject({
      notSure: true,
      areas: [],
    });
    const { t, requestId, family } = await scene();
    await t.run((ctx) => ctx.db.patch(requestId, { status: 'covered' }));
    expect(await family.query(api.maps.ready, { requestId })).toMatchObject({ searching: false, areas: [] });
  });

  it("a place not on our list is shown at its thana's centre, never at a picked point", async () => {
    const { t, where } = await setupMatching();
    await setFeatures(t, { mapView: true });
    const { requestId, as } = await postRequest(t, where, { approxLat: 22.3411, approxLng: 91.8199 });
    const map = await as.query(api.maps.ready, { requestId });
    expect(map?.place).toMatchObject({ kind: 'area', lat: 22.35, lng: 91.83 });
  });
});

describe('maps.donors', () => {
  it('is for the owner: first name and thana of the donors who said yes, no number', async () => {
    const { t, where, requestId, family, nasrin } = await scene();
    await respond(t, requestId, await signedInDonor(t, where), 'notified');
    expect(await codeOf(t.query(api.maps.donors, { requestId }))).toBe('ERR_UNAUTHENTICATED');
    expect(await codeOf(nasrin.as.query(api.maps.donors, { requestId }))).toBe('ERR_NOT_FOUND');
    const list = await family.query(api.maps.donors, { requestId });
    expect(list).toEqual([
      {
        responseId: expect.any(String),
        firstName: 'Nasrin',
        area: { name: { en: 'Kotwali', bn: 'কোতোয়ালী' }, lat: 22.35, lng: 91.83 },
        trip: null,
        arrivedAt: null,
      },
    ]);
    await setFeatures(t, {});
    expect(await codeOf(family.query(api.maps.donors, { requestId }))).toBe('ERR_NOT_FOUND');
  });

  it('shows a trip from its start, rounded, and hides it when paused, switched off or suspended', async () => {
    const { t, requestId, family, nasrin } = await scene();
    const { tripId } = await start(nasrin, requestId);
    const seen = async () => (await family.query(api.maps.donors, { requestId }))![0]!.trip;
    expect(await seen()).toEqual({ position: null });
    expect(await nasrin.as.mutation(api.trips.move, { tripId, ...ON_THE_WAY })).toEqual({ sharing: true });
    expect(await seen()).toEqual({ position: { lat: 22.35, lng: 91.83, at: expect.any(Number), km: 1.1 } });

    await t.run((ctx) => ctx.db.patch(requestId, { revealsFrozen: true }));
    expect(await seen()).toBeNull();
    await t.run((ctx) => ctx.db.patch(requestId, { revealsFrozen: false }));
    await t.run((ctx) => ctx.db.patch(nasrin.profileId, { status: 'suspended' }));
    expect(await seen()).toBeNull();
    await t.run((ctx) => ctx.db.patch(nasrin.profileId, { status: 'active' }));
    await setFeatures(t, { mapView: true });
    expect(await seen()).toBeNull();
  });
});

describe('maps.forDonor', () => {
  it('shows an alerted donor where to go; sharing only with a confirmed place', async () => {
    const { t, where, requestId, family, nasrin } = await scene();
    const alerted = await signedInDonor(t, where);
    await respond(t, requestId, alerted, 'notified');
    const stranger = await signedInDonor(t, where);
    const ask = { requestId };
    expect(await codeOf(t.query(api.maps.forDonor, ask))).toBe('ERR_UNAUTHENTICATED');
    expect(await codeOf(family.query(api.maps.forDonor, ask))).toBe('ERR_FORBIDDEN');
    expect(await codeOf(stranger.as.query(api.maps.forDonor, ask))).toBe('ERR_NOT_FOUND');
    expect(await alerted.as.query(api.maps.forDonor, ask)).toMatchObject({ confirmed: false, trip: null, share: null });
    expect(await nasrin.as.query(api.maps.forDonor, ask)).toMatchObject({
      place: { kind: 'hospital' },
      km: 1.1,
      confirmed: true,
      trip: null,
      share: { consented: false, maxMinutes: 120, updateSec: 15, tripArriveMeters: 200, tripStartHideMeters: 500 },
    });
    const { tripId, endsAt } = await start(nasrin, requestId);
    expect(await nasrin.as.query(api.maps.forDonor, ask)).toMatchObject({
      trip: { tripId, endsAt },
      share: { consented: true },
    });
    await setFeatures(t, { mapView: true });
    expect(await nasrin.as.query(api.maps.forDonor, ask)).toMatchObject({ trip: null, share: null });
    await setFeatures(t, { liveTrip: true });
    expect(await codeOf(nasrin.as.query(api.maps.forDonor, ask))).toBe('ERR_NOT_FOUND');
  });
});

it('a merge moves the donor and their trip to the other request; the old alert shows that one (Q-076)', async () => {
  const { t, where, requestId, family, nasrin, responseId } = await scene();
  const { tripId } = await start(nasrin, requestId);
  const into = await postRequest(t, where);
  await t.run(async (ctx) => {
    await ctx.db.patch(responseId, { requestId: into.requestId, mergedFromId: requestId });
    await ctx.db.patch(requestId, { status: 'closed', closeReason: 'merged', mergedIntoId: into.requestId });
  });
  expect(await nasrin.as.query(api.maps.forDonor, { requestId })).toMatchObject({
    requestId: into.requestId,
    trip: { tripId },
  });
  expect(await into.as.query(api.maps.donors, { requestId: into.requestId })).toMatchObject([
    { firstName: 'Nasrin', trip: { position: null } },
  ]);
  expect(await family.query(api.maps.donors, { requestId })).toBeNull();
});

describe('trips.start', () => {
  it('needs both switches, a confirmed place on an open request, and the family in the app', async () => {
    const { t, where, requestId, family, nasrin, responseId } = await scene();
    expect(await codeOf(t.mutation(api.trips.start, { requestId, lang: 'en' }))).toBe('ERR_UNAUTHENTICATED');
    expect(await codeOf(family.mutation(api.trips.start, { requestId, lang: 'en' }))).toBe('ERR_FORBIDDEN');
    for (const features of [{}, { mapView: true }, { liveTrip: true }]) {
      await setFeatures(t, features);
      expect(await codeOf(start(nasrin, requestId))).toBe('ERR_NOT_FOUND');
    }
    await setFeatures(t, { mapView: true, liveTrip: true });
    const standby = await signedInDonor(t, where);
    await respond(t, requestId, standby, 'standby');
    expect(await codeOf(start(standby, requestId))).toBe('ERR_NOT_FOUND');

    await t.run((ctx) => ctx.db.patch(requestId, { revealsFrozen: true }));
    expect(await codeOf(start(nasrin, requestId))).toBe('ERR_REVEALS_FROZEN');
    await t.run((ctx) => ctx.db.patch(requestId, { revealsFrozen: false }));
    await family.mutation(api.requests.close, { requestId, reason: 'not_needed' });
    expect((await t.run((ctx) => ctx.db.get(responseId)))?.state).toBe('confirmed');
    expect(await codeOf(start(nasrin, requestId))).toBe('ERR_REQUEST_CLOSED');
    expect(await tripRows(t)).toEqual([]);
  });

  it('asks for consent once per consent version, and a second tap returns the running trip', async () => {
    const { t, requestId, nasrin } = await scene();
    expect(await codeOf(start(nasrin, requestId, false))).toBe('ERR_CONSENT_REQUIRED');
    const first = await start(nasrin, requestId);
    expect(first.endsAt - Date.now()).toBeGreaterThan(119 * MIN);
    expect(await start(nasrin, requestId, false)).toEqual(first);
    const consents = () =>
      t.run(async (ctx) => (await ctx.db.query('consents').collect()).filter((c) => c.kind === 'live_trip'));
    expect(await consents()).toMatchObject([
      { profileId: nasrin.profileId, version: defaultSettings().consentVersion, lang: 'en' },
    ]);
    await nasrin.as.mutation(api.trips.stop, { tripId: first.tripId });
    expect((await start(nasrin, requestId, false)).tripId).not.toBe(first.tripId);

    await setting(t, 'consentVersion', '2027-01-01');
    await t.run((ctx) => ctx.db.patch(nasrin.profileId, { consentVersion: '2027-01-01' }));
    await t.run(async (ctx) => {
      for (const trip of await ctx.db.query('trips').collect()) await ctx.db.delete(trip._id);
    });
    expect(await codeOf(start(nasrin, requestId, false))).toBe('ERR_CONSENT_REQUIRED');
  });

  it('a donor shares one trip at a time, at most 20 starts a day', async () => {
    const { t, where, requestId, nasrin } = await scene();
    const other = await postRequest(t, where);
    await respond(t, other.requestId, nasrin);
    await start(nasrin, requestId);
    await start(nasrin, other.requestId);
    expect(await tripRows(t)).toHaveLength(1);
    expect(await endReasons(t)).toEqual(['stopped']);
    for (let i = 0; i < 18; i++) await start(nasrin, i % 2 ? other.requestId : requestId);
    expect(await codeOf(start(nasrin, requestId))).toBe('ERR_RATE_LIMITED');
  });
});

describe('trips.move', () => {
  it('keeps only the latest position, at most one per S-39, and never one outside Bangladesh', async () => {
    const { t, requestId, nasrin } = await scene();
    const { tripId } = await start(nasrin, requestId);
    const move = (point: { lat: number; lng: number }) => nasrin.as.mutation(api.trips.move, { tripId, ...point });
    await move(ON_THE_WAY);
    await move({ lat: 22.34, lng: 91.83 }); // too soon
    expect(await tripRows(t)).toMatchObject([{ lat: 22.35, lng: 91.83 }]);
    vi.advanceTimersByTime(15 * 1000);
    expect(await move({ lat: 0, lng: 0 })).toEqual({ sharing: true });
    expect(await move({ lat: Number.NaN, lng: 91.83 })).toEqual({ sharing: true });
    expect(await tripRows(t)).toMatchObject([{ lat: 22.35, lng: 91.83 }]);
    await move({ lat: 22.3449, lng: 91.8301 });
    expect(await tripRows(t)).toMatchObject([{ lat: 22.345, lng: 91.83 }]);
  });

  it('ends near the hospital: the position is gone, the time of arrival stays', async () => {
    const { t, requestId, family, nasrin, responseId } = await scene();
    const { tripId } = await start(nasrin, requestId);
    await nasrin.as.mutation(api.trips.move, { tripId, ...ON_THE_WAY });
    expect(await nasrin.as.mutation(api.trips.move, { tripId, ...HOSPITAL })).toEqual({
      sharing: false,
      reason: 'arrived',
    });
    expect(await tripRows(t)).toEqual([]);
    expect(await endReasons(t)).toEqual(['arrived']);
    const arrivedAt = (await t.run((ctx) => ctx.db.get(responseId)))?.arrivedAt;
    expect(arrivedAt).toBeGreaterThanOrEqual(NOW);
    expect(await family.query(api.maps.donors, { requestId })).toMatchObject([{ trip: null, arrivedAt }]);
    expect(await nasrin.as.query(api.maps.forDonor, { requestId })).toMatchObject({ trip: null, arrived: true });
    expect(await nasrin.as.mutation(api.trips.move, { tripId, ...ON_THE_WAY })).toEqual({
      sharing: false,
      reason: 'ended',
    });
    await start(nasrin, requestId);
    expect((await t.run((ctx) => ctx.db.get(responseId)))?.arrivedAt).toBeUndefined();
  });

  it("another donor can neither move nor stop it, and a switch turned off ends it at the phone's next message", async () => {
    const { t, where, requestId, nasrin } = await scene();
    const { tripId } = await start(nasrin, requestId);
    const other = await signedInDonor(t, where);
    expect(await codeOf(t.mutation(api.trips.move, { tripId, ...ON_THE_WAY }))).toBe('ERR_UNAUTHENTICATED');
    expect(await codeOf(t.mutation(api.trips.stop, { tripId }))).toBe('ERR_UNAUTHENTICATED');
    expect(await other.as.mutation(api.trips.move, { tripId, ...ON_THE_WAY })).toEqual({
      sharing: false,
      reason: 'ended',
    });
    await other.as.mutation(api.trips.stop, { tripId });
    const [row] = await tripRows(t);
    expect(row?._id).toBe(tripId);
    expect(row?.lat).toBeUndefined();

    await setFeatures(t, { mapView: true });
    expect(await nasrin.as.mutation(api.trips.move, { tripId, ...ON_THE_WAY })).toEqual({
      sharing: false,
      reason: 'ended',
    });
    expect(await tripRows(t)).toEqual([]);
  });

  it('never ends by arriving when the place is not on our list', async () => {
    const { t, where, nasrin } = await scene();
    const typed = await postRequest(t, where);
    await respond(t, typed.requestId, nasrin);
    const { tripId } = await start(nasrin, typed.requestId);
    expect(await nasrin.as.mutation(api.trips.move, { tripId, lat: 22.35, lng: 91.83 })).toEqual({ sharing: true });
    expect(await typed.as.query(api.maps.donors, { requestId: typed.requestId })).toMatchObject([
      { trip: { position: { km: null } } },
    ]);
  });
});

describe('every end of a trip deletes the position', () => {
  async function sharing() {
    const s = await scene({ unitsNeeded: 1 });
    const { tripId, endsAt } = await start(s.nasrin, s.requestId);
    await s.nasrin.as.mutation(api.trips.move, { tripId, ...ON_THE_WAY });
    expect(await tripRows(s.t)).toHaveLength(1);
    return { ...s, tripId, endsAt };
  }
  type Sharing = Awaited<ReturnType<typeof sharing>>;

  const ends: [string, string, (s: Sharing) => Promise<unknown>][] = [
    ['the donor stops', 'stopped', (s) => s.nasrin.as.mutation(api.trips.stop, { tripId: s.tripId })],
    [
      'the donor withdraws',
      'withdrew',
      (s) => s.nasrin.as.mutation(api.responses.withdraw, { responseId: s.responseId }),
    ],
    [
      "the family can't reach the donor",
      'withdrew',
      (s) =>
        s.family.mutation(api.requests.markDonorNotResponding, { requestId: s.requestId, responseId: s.responseId }),
    ],
    [
      'the request closes',
      'closed',
      (s) => s.family.mutation(api.requests.close, { requestId: s.requestId, reason: 'fulfilled' }),
    ],
    [
      'the family says the donation happened',
      'closed',
      (s) =>
        s.family.mutation(api.responses.recordOutcome, {
          requestId: s.requestId,
          responseId: s.responseId,
          outcome: 'donated',
        }),
    ],
    [
      'the donor says the donation happened',
      'closed',
      (s) => s.nasrin.as.mutation(api.responses.recordOutcome, { requestId: s.requestId, outcome: 'donated' }),
    ],
    ['one blocks the other', 'blocked', (s) => s.nasrin.as.mutation(api.blocks.create, { profileId: s.familyId })],
    [
      'the donor deletes the account',
      'deleted',
      (s) => s.nasrin.as.mutation(api.profiles.requestDeletion, { confirmWord: 'DELETE' }),
    ],
  ];
  it.each(ends)('%s', async (_name, reason, end) => {
    const s = await sharing();
    await end(s);
    expect(await tripRows(s.t)).toEqual([]);
    expect(await endReasons(s.t)).toEqual([reason]);
    expect(JSON.stringify(await s.t.run((ctx) => ctx.db.query('events').collect()))).not.toContain('22.35');
  });

  it('its time is over (S-38): hidden at once, deleted by the job', async () => {
    const s = await sharing();
    vi.setSystemTime(s.endsAt);
    expect((await s.family.query(api.maps.donors, { requestId: s.requestId }))?.[0]?.trip).toBeNull();
    await s.t.mutation(internal.trips.expire, {});
    expect(await tripRows(s.t)).toEqual([]);
    expect(await endReasons(s.t)).toEqual(['expired']);
  });

  it('"Not yet" keeps it going', async () => {
    const s = await sharing();
    await s.nasrin.as.mutation(api.responses.recordOutcome, { requestId: s.requestId, outcome: 'not_yet' });
    expect(await tripRows(s.t)).toHaveLength(1);
  });
});

it('"Download my data" holds a running trip and the time of arrival', async () => {
  const { t, requestId, nasrin, responseId } = await scene();
  const { tripId } = await start(nasrin, requestId);
  await nasrin.as.mutation(api.trips.move, { tripId, ...ON_THE_WAY });
  await t.run((ctx) => ctx.db.patch(responseId, { arrivedAt: NOW }));
  const { myDataFile } = await import('./_lib/myData');
  const file = await t.run(async (ctx) => myDataFile(ctx, (await ctx.db.get(nasrin.profileId))!, NOW));
  expect(file.sharedTrips).toMatchObject([{ position: { lat: 22.35, lng: 91.83 } }]);
  expect(file.responses).toMatchObject([{ arrivedAt: new Date(NOW).toISOString() }]);
});

it('a practice request and a real account never meet on the map', async () => {
  const { t, requestId } = await scene();
  const { as, userId } = await signIn(t, 'map-practice@example.com');
  await insertProfile(t, userId, { isDemo: true });
  expect(await codeOf(as.query(api.maps.ready, { requestId }))).not.toBeNull();
  expect(await codeOf(as.query(api.maps.donors, { requestId }))).not.toBeNull();
});
