/**
 * Donation history and milestones (F-506, US-D12, SCR-D06, Q-083): `donors.history` — who may read it, which answers
 * are donations, the day, place and group of each, the order, the badges and the next eligible date; and
 * `responses.recordOutcome` keeping `donatedOn` only with "Yes, I donated". Fake timers keep the push component quiet.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { api } from './_generated/api';
import type { Doc, Id } from './_generated/dataModel';
import { readAppError } from './_lib/errors';
import { defaultSettings } from './rules/settings';
import { dhakaDate } from './rules/time';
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

const SEC = 1000;
const DAY = 24 * 60 * 60 * SEC;
const NOW = Date.UTC(2026, 11, 1, 4, 0); // 10:00 in Dhaka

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

async function advanceTo(t: T, at: number) {
  vi.advanceTimersByTime(Math.max(0, at - Date.now()));
  await t.finishInProgressScheduledFunctions();
}

let people = 0;
async function signedInDonor(t: T, where: MatchPlaces, options: DonorOptions = {}) {
  people += 1;
  const { as, userId } = await signIn(t, `history${people}@example.com`);
  const ids = await donor(t, where, { authUserId: userId, ...options });
  return { as, ...ids };
}
type Donor = Awaited<ReturnType<typeof signedInDonor>>;

type AnswerFields = Partial<Omit<Doc<'responses'>, '_id' | '_creationTime' | 'outcomeDonor'>> & {
  /** "Yes, I donated" unless given; `none` = no answer to "Did the donation happen?" yet. */
  outcomeDonor?: Doc<'responses'>['outcomeDonor'] | 'none';
};

/** The donor's answer to `requestId`, already in, written straight to the table. */
const answer = (t: T, d: Donor, requestId: Id<'requests'>, fields: AnswerFields = {}) => {
  const { outcomeDonor = 'donated', ...rest } = fields;
  return t.run((ctx) =>
    ctx.db.insert('responses', {
      requestId,
      donorProfileId: d.donorProfileId,
      donorId: d.profileId,
      wave: 1,
      state: 'confirmed',
      notifiedAt: Date.now(),
      confirmedAt: Date.now(),
      callMode: 'mutual',
      ...(outcomeDonor === 'none' ? {} : { outcomeDonor, outcomeDonorAt: Date.now() }),
      isDemo: false,
      ...rest,
    }),
  );
};

type RequestFields = {
  hospitalId?: Id<'hospitals'>;
  placeText?: string | undefined;
  status?: 'closed';
  closedAt?: number;
  isDemo?: boolean;
  bloodGroup?: Doc<'requests'>['bloodGroup'];
  component?: Doc<'requests'>['component'];
};
const patchRequest = (t: T, requestId: Id<'requests'>, fields: RequestFields) =>
  t.run((ctx) => ctx.db.patch(requestId, fields));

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
      lat: 22.359812,
      lng: 91.830634,
      active: true,
      isDemo: false,
    }),
  );

describe('access', () => {
  it('signed out: ERR_UNAUTHENTICATED', async () => {
    const { t } = await setupMatching();
    await setFeatures(t, { donorHistory: true });
    expect(await codeOf(t.query(api.donors.history, {}))).toBe('ERR_UNAUTHENTICATED');
  });

  it('null while the switch is off, and for a member who never set up as a donor', async () => {
    const { t, where } = await setupMatching();
    const a = await signedInDonor(t, where);
    expect(await a.as.query(api.donors.history, {})).toBeNull();

    await setFeatures(t, { donorHistory: true });
    const { as: member, userId } = await signIn(t, 'history-member@example.com');
    await insertProfile(t, userId);
    expect(await member.query(api.donors.history, {})).toBeNull();
    expect(await a.as.query(api.donors.history, {})).toMatchObject({ donations: [], total: 0 });
  });

  it('a frozen account can still read its own history (read-only, G6)', async () => {
    const { t, where } = await setupMatching();
    await setFeatures(t, { donorHistory: true });
    const a = await signedInDonor(t, where, { profile: { status: 'frozen' } });
    const { requestId } = await postRequest(t, where);
    await answer(t, a, requestId);
    expect((await a.as.query(api.donors.history, {}))?.total).toBe(1);
  });

  it('only the donor’s own donations; practice and real never mix', async () => {
    const { t, where } = await setupMatching();
    await setFeatures(t, { donorHistory: true });
    const a = await signedInDonor(t, where);
    const b = await signedInDonor(t, where);
    const { requestId } = await postRequest(t, where);
    const { requestId: practice } = await postRequest(t, where);
    await patchRequest(t, practice, { isDemo: true });
    await answer(t, b, requestId);
    await answer(t, a, requestId, { isDemo: true });
    await answer(t, a, practice);
    expect(await a.as.query(api.donors.history, {})).toMatchObject({ donations: [], total: 0 });
    expect((await b.as.query(api.donors.history, {}))?.total).toBe(1);
  });
});

describe('which answers are donations', () => {
  it('only “Yes, I donated” — also when the donor was later marked not responding or withdrew', async () => {
    const { t, where } = await setupMatching();
    await setFeatures(t, { donorHistory: true });
    const a = await signedInDonor(t, where);
    const ids: Id<'requests'>[] = [];
    for (let i = 0; i < 7; i++) ids.push((await postRequest(t, where)).requestId);
    const [r0, r1, r2, r3, r4, r5, r6] = ids as [
      Id<'requests'>,
      Id<'requests'>,
      Id<'requests'>,
      Id<'requests'>,
      Id<'requests'>,
      Id<'requests'>,
      Id<'requests'>,
    ];
    const listed = [
      await answer(t, a, r0),
      await answer(t, a, r1, { state: 'not_responding' }),
      await answer(t, a, r2, { state: 'withdrew' }),
    ];
    await answer(t, a, r3, { outcomeDonor: 'did_not_donate' });
    await answer(t, a, r4, { outcomeDonor: 'not_yet' });
    await answer(t, a, r5, { outcomeDonor: 'none' });
    await answer(t, a, r6, { state: 'declined', outcomeDonor: 'none' });
    const history = await a.as.query(api.donors.history, {});
    expect(history?.total).toBe(3);
    expect(new Set(history?.donations.map((d) => d.responseId))).toEqual(new Set(listed));
  });

  it('a request closed or merged later still counts; one deleted since is left out', async () => {
    const { t, where } = await setupMatching();
    await setFeatures(t, { donorHistory: true });
    const a = await signedInDonor(t, where);
    const { requestId: closed } = await postRequest(t, where);
    const { requestId: gone } = await postRequest(t, where);
    await patchRequest(t, closed, { status: 'closed', closedAt: Date.now() });
    await answer(t, a, closed);
    await answer(t, a, gone);
    await t.run((ctx) => ctx.db.delete(gone));
    expect((await a.as.query(api.donors.history, {}))?.total).toBe(1);
  });
});

describe('each row', () => {
  it('the day the donor chose, else the Dhaka day of the answer; newest first', async () => {
    const { t, where } = await setupMatching();
    await setFeatures(t, { donorHistory: true });
    const a = await signedInDonor(t, where);
    const { requestId: first } = await postRequest(t, where);
    const { requestId: second } = await postRequest(t, where);
    const { requestId: third } = await postRequest(t, where);
    const lateNight = Date.UTC(2026, 10, 20, 19, 30); // 21 Nov, 01:30 in Dhaka
    const older = await answer(t, a, first, { donatedOn: '2026-11-10', outcomeDonorAt: Date.UTC(2026, 10, 12) });
    const newest = await answer(t, a, second, { donatedOn: '2026-11-25', outcomeDonorAt: Date.UTC(2026, 10, 25) });
    const undated = await answer(t, a, third, { outcomeDonorAt: lateNight });
    const history = await a.as.query(api.donors.history, {});
    expect(history?.donations.map((d) => [d.responseId, d.date])).toEqual([
      [newest, '2026-11-25'],
      [undated, '2026-11-21'],
      [older, '2026-11-10'],
    ]);
  });

  it('the place as donors saw it: the listed hospital, else the typed place (numbers masked), else the thana', async () => {
    const { t, where } = await setupMatching();
    await setFeatures(t, { donorHistory: true });
    const a = await signedInDonor(t, where);
    const hospitalId = await hospital(t, where);
    const { requestId: listed } = await postRequest(t, where);
    const { requestId: typed } = await postRequest(t, where);
    const { requestId: thanaOnly } = await postRequest(t, where);
    await patchRequest(t, listed, { hospitalId, placeText: undefined });
    await patchRequest(t, typed, { placeText: 'Max Hospital, call 01712345678' });
    await patchRequest(t, thanaOnly, { placeText: undefined });
    await answer(t, a, listed, { donatedOn: '2026-11-30' });
    await answer(t, a, typed, { donatedOn: '2026-11-29' });
    await answer(t, a, thanaOnly, { donatedOn: '2026-11-28' });
    const thana = (await t.run((ctx) => ctx.db.get(where.upazilaId)))!;
    const history = await a.as.query(api.donors.history, {});
    const [h, p, th] = history!.donations;
    expect(h?.place).toEqual({ en: 'Chattogram Medical College Hospital', bn: 'চট্টগ্রাম মেডিকেল কলেজ হাসপাতাল' });
    expect(p?.place.en).toContain('Max Hospital');
    expect(p?.place.en).not.toContain('01712345678');
    expect(th?.place).toEqual({ en: thana.nameEn, bn: thana.nameBn });
    expect(JSON.stringify(history)).not.toMatch(/Amina|01812345678|\+?8801[3-9]\d{8}/);
  });

  it('a request a moderator hid stays listed, with its hospital or thana — never the place typed on it', async () => {
    const { t, where } = await setupMatching();
    await setFeatures(t, { donorHistory: true });
    const a = await signedInDonor(t, where);
    const { requestId } = await postRequest(t, where);
    await t.run((ctx) => ctx.db.patch(requestId, { placeText: 'Max Hospital, Mehedibag', hiddenByModerator: true }));
    await answer(t, a, requestId, { donatedOn: '2026-11-30' });
    const thana = (await t.run((ctx) => ctx.db.get(where.upazilaId)))!;
    const history = await a.as.query(api.donors.history, {});
    expect(history?.donations.map((d) => d.place)).toEqual([{ en: thana.nameEn, bn: thana.nameBn }]);
  });

  it('the donor’s own group and the request’s component; the request’s group while the donor’s is unknown', async () => {
    const { t, where } = await setupMatching();
    await setFeatures(t, { donorHistory: true });
    const known = await signedInDonor(t, where, { bloodGroup: 'O-' });
    const unknown = await signedInDonor(t, where, { bloodGroup: 'unknown' });
    const { requestId: named } = await postRequest(t, where);
    const { requestId: anyGroup } = await postRequest(t, where);
    await patchRequest(t, named, { bloodGroup: 'O+', component: 'platelets' });
    await patchRequest(t, anyGroup, { bloodGroup: 'any' });
    await answer(t, known, named);
    await answer(t, unknown, named, { donatedOn: '2026-11-30' });
    await answer(t, unknown, anyGroup, { donatedOn: '2026-11-29' });
    expect((await known.as.query(api.donors.history, {}))?.donations).toMatchObject([
      { group: 'O-', component: 'platelets' },
    ]);
    expect((await unknown.as.query(api.donors.history, {}))?.donations).toMatchObject([
      { group: 'O+', component: 'platelets' },
      { group: null, component: 'whole_blood' },
    ]);
  });
});

describe('badges and the next eligible date', () => {
  it('the 1st badge after one donation; how many are still to go for the others', async () => {
    const { t, where } = await setupMatching();
    await setFeatures(t, { donorHistory: true });
    const eligibleFrom = NOW + 90 * DAY;
    const a = await signedInDonor(t, where, { eligibleFrom });
    const { requestId } = await postRequest(t, where);
    await answer(t, a, requestId);
    expect(await a.as.query(api.donors.history, {})).toMatchObject({
      total: 1,
      milestones: [
        { count: 1, earned: true, left: 0 },
        { count: 5, earned: false, left: 4 },
        { count: 10, earned: false, left: 9 },
        { count: 25, earned: false, left: 24 },
      ],
      eligibleFrom,
    });
  });
});

describe('responses.recordOutcome keeps the day with the answer', () => {
  it('“Yes, I donated” on a chosen day lists it on that day; changing the answer takes it off again', async () => {
    const { t, where } = await setupMatching();
    await setFeatures(t, { donorHistory: true });
    const a = await signedInDonor(t, where);
    const { requestId } = await postRequest(t, where, { unitsNeeded: 1 });
    await advanceTo(t, Date.now() + SEC);
    await a.as.mutation(api.responses.accept, {
      requestId,
      clientId: 'history-0001',
      selfCheck: true,
      callMode: 'mutual',
    });
    const responseOf = async () =>
      (await t.run((ctx) =>
        ctx.db
          .query('responses')
          .withIndex('by_request_donor', (q) => q.eq('requestId', requestId).eq('donorProfileId', a.donorProfileId))
          .first(),
      ))!;
    expect((await responseOf()).state).toBe('confirmed');
    const confirmedDay = dhakaDate((await responseOf()).confirmedAt!);
    await advanceTo(t, Date.now() + 2 * DAY);

    await a.as.mutation(api.responses.recordOutcome, { requestId, outcome: 'donated', donationDate: confirmedDay });
    expect((await responseOf()).donatedOn).toBe(confirmedDay);
    const history = await a.as.query(api.donors.history, {});
    expect(history?.donations).toMatchObject([{ date: confirmedDay, group: 'B+', component: 'whole_blood' }]);
    expect(history?.donations[0]?.place.en).toContain('Max Hospital');

    await a.as.mutation(api.responses.recordOutcome, { requestId, outcome: 'did_not_donate' });
    expect((await responseOf()).donatedOn).toBeUndefined();
    expect(await a.as.query(api.donors.history, {})).toMatchObject({ donations: [], total: 0 });
  });
});
