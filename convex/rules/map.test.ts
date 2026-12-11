import { describe, expect, it } from 'vitest';

import {
  hasArrived,
  mapGroups,
  maySend,
  movedTooSoon,
  readyByPlace,
  shownCount,
  tripEndsAt,
  tripPosition,
} from './map';
import { rankCandidates, type Fitting } from './ranking';
import { defaultSettings } from './settings';

const S = defaultSettings();
const HOUR = 60 * 60 * 1000;
/** 27 Nov 2026, 10:00 in Dhaka. */
const NOW = Date.UTC(2026, 10, 27, 4, 0);

const HOSPITAL = { lat: 22.359, lng: 91.831 };
const PLACES = new Map([
  ['u1', { lat: 22.35, lng: 91.83 }],
  ['u2', { lat: 22.4, lng: 91.83 }],
  ['u3', { lat: 22.5, lng: 91.83 }],
]);
const REQUEST = {
  requesterId: 'requester',
  bloodGroup: 'B+' as const,
  component: 'whole_blood' as const,
  verified: false,
  districtId: 'd1',
  upazilaId: 'u1',
  isDemo: false,
  point: HOSPITAL,
};

let ids = 0;
function donor(overrides: Partial<Fitting> = {}): Fitting {
  ids += 1;
  return {
    profileId: `p${ids}`,
    bloodGroup: 'B+',
    gender: 'male',
    neverDonated: true,
    districtId: 'd1',
    upazilaId: 'u1',
    travelRange: 'district',
    availability: 'available',
    plateletOptIn: false,
    live: true,
    isDemo: false,
    dateOfBirth: '1999-04-12',
    blocked: false,
    verifiedRequestsOnly: false,
    ...overrides,
  };
}

const ready = (donors: Fitting[], request: Partial<Parameters<typeof readyByPlace>[1]> = {}) =>
  readyByPlace(donors, { ...REQUEST, ...request }, PLACES, S, NOW);

describe('readyByPlace (F-409, Q-096)', () => {
  it('counts donors per thana, nearest first, with the distance to the hospital', () => {
    const list = ready([
      donor({ upazilaId: 'u3' }),
      donor({ upazilaId: 'u1' }),
      donor({ upazilaId: 'u2' }),
      donor({ upazilaId: 'u1' }),
    ]);
    expect(list.map((p) => [p.placeId, p.count])).toEqual([
      ['u1', 2],
      ['u2', 1],
      ['u3', 1],
    ]);
    expect(list[0]?.km).toBeCloseTo(1, 0);
    expect(list[2]?.km).toBeGreaterThan(15);
  });

  it('two thanas equally far away keep a steady order', () => {
    const places = new Map([
      ['b', { lat: 22.4, lng: 91.831 }],
      ['a', { lat: 22.4, lng: 91.831 }],
    ]);
    const list = readyByPlace([donor({ upazilaId: 'b' }), donor({ upazilaId: 'a' })], REQUEST, places, S, NOW);
    expect(list.map((p) => p.placeId)).toEqual(['a', 'b']);
    const back = readyByPlace([donor({ upazilaId: 'a' }), donor({ upazilaId: 'b' })], REQUEST, places, S, NOW);
    expect(back.map((p) => p.placeId)).toEqual(['a', 'b']);
  });

  it.each<[string, Partial<Fitting>]>([
    ['practice donor for a real request', { isDemo: true }],
    ['not live', { live: false }],
    ['paused', { availability: 'paused' }],
    ['unavailable', { availability: 'unavailable' }],
    ['the requester', { profileId: 'requester' }],
    ['blocked either way', { blocked: true }],
    ['a compatible but different group', { bloodGroup: 'O-' }],
    ['unknown group', { bloodGroup: 'unknown' }],
    ['another district', { districtId: 'd2' }],
    ['only their own thana, elsewhere', { travelRange: 'thana', upazilaId: 'u2' }],
    ['verified requests only', { verifiedRequestsOnly: true }],
    ['gave blood last month', { neverDonated: false, lastDonationDate: '2026-11-01', lastDonationType: 'whole_blood' }],
    ['under 18', { dateOfBirth: '2010-01-01' }],
  ])('leaves out: %s', (_why, overrides) => {
    expect(ready([donor(overrides)])).toEqual([]);
  });

  it('platelets need the opt-in; "any group" counts every group; "not sure" counts nobody', () => {
    expect(ready([donor()], { component: 'platelets' })).toEqual([]);
    expect(ready([donor({ plateletOptIn: true })], { component: 'platelets' })).toHaveLength(1);
    expect(ready([donor({ bloodGroup: 'O-' }), donor()], { bloodGroup: 'any' })[0]?.count).toBe(2);
    expect(ready([donor()], { bloodGroup: 'not_sure' })).toEqual([]);
    expect(mapGroups('AB+', 'whole_blood')).toEqual(['AB+']);
  });

  it('a thana without a known centre is left out, never guessed', () => {
    expect(ready([donor({ upazilaId: 'nowhere' })])).toEqual([]);
  });

  it('counts the donors matching would alert, whatever their alert limits say at the moment', () => {
    const busy = {
      ...donor(),
      donorProfileId: 'dp1',
      lastActiveAt: NOW - HOUR,
      alertsToday: 99,
      alertsLast7Days: 99,
      alertCapPerDay: 1,
      quietStart: '00:00',
      quietEnd: '23:59',
      urgentOverride: false,
      noShowAt: [],
    };
    expect(ready([busy])).toHaveLength(1);
    const match = { ...REQUEST, urgency: 'today' as const, neighbours: new Set<string>() };
    const options = { finalWave: false, alreadyNotified: new Set<string>() };
    expect(rankCandidates([busy], match, PLACES, S, NOW, options)).toEqual([]);
    const calm = { ...busy, alertsToday: 0, quietEnd: '00:01' };
    expect(rankCandidates([calm], match, PLACES, S, NOW, options)).toHaveLength(1);
  });
});

describe('shownCount (S-41)', () => {
  it('gives no number below the smallest one shown', () => {
    expect([1, 2, 3, 12].map((count) => shownCount(count, S))).toEqual([null, null, 3, 12]);
  });
});

describe('a shared trip (F-410)', () => {
  it('rounds a position to about 100 m and refuses one outside Bangladesh', () => {
    expect(tripPosition({ lat: 22.3596789, lng: 91.8312345 })).toEqual({ lat: 22.36, lng: 91.831 });
    expect(tripPosition({ lat: 51.5, lng: -0.12 })).toBeNull();
    expect(tripPosition({ lat: Number.NaN, lng: 91.8 })).toBeNull();
  });

  it('ends after S-38 at the latest', () => {
    expect(tripEndsAt(NOW, S) - NOW).toBe(2 * HOUR);
  });

  it('has arrived within S-40 of the hospital', () => {
    expect(hasArrived({ lat: 22.36, lng: 91.831 }, HOSPITAL, S)).toBe(true);
    expect(hasArrived({ lat: 22.362, lng: 91.831 }, HOSPITAL, S)).toBe(false);
  });

  it('takes a position every S-39 seconds, with a second of grace for the phone’s timer', () => {
    expect(movedTooSoon(undefined, NOW, S)).toBe(false);
    expect(movedTooSoon(NOW - 5_000, NOW, S)).toBe(true);
    expect(movedTooSoon(NOW - 14_000, NOW, S)).toBe(false);
  });

  it('sends nothing near the start (S-42) unless the hospital is there too', () => {
    const home = { lat: 22.4, lng: 91.83 };
    expect(maySend(home, home, HOSPITAL, S)).toBe(false);
    expect(maySend({ lat: 22.403, lng: 91.83 }, home, HOSPITAL, S)).toBe(false);
    expect(maySend({ lat: 22.406, lng: 91.83 }, home, HOSPITAL, S)).toBe(true);
    expect(maySend({ lat: 22.406, lng: 91.83 }, home, null, S)).toBe(true);
    expect(maySend({ lat: 22.403, lng: 91.83 }, home, null, S)).toBe(false);
    const beside = { lat: 22.3595, lng: 91.831 };
    expect(maySend(beside, beside, HOSPITAL, S)).toBe(true);
  });
});
