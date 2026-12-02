import { describe, expect, it } from 'vitest';

import { rankCandidates, recentNoShows, verifiedOnlyApplies, type Candidate, type MatchRequest } from './ranking';
import { defaultSettings } from './settings';

const S = defaultSettings();
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
/** 27 Nov 2026, 10:00 in Dhaka. */
const NOW = Date.UTC(2026, 10, 27, 4, 0);

const PLACES = new Map([
  ['u1', { lat: 22.35, lng: 91.83 }],
  ['u2', { lat: 22.4, lng: 91.83 }], // ≈ 5.6 km north of u1
  ['u3', { lat: 22.3, lng: 91.83 }], // ≈ 5.6 km south
  ['u4', { lat: 22.5, lng: 91.83 }], // ≈ 16.7 km north
]);

const REQUEST: MatchRequest = {
  requesterId: 'requester',
  bloodGroup: 'B+',
  component: 'whole_blood',
  urgency: 'today',
  verified: false,
  districtId: 'd1',
  upazilaId: 'u1',
  neighbours: new Set(['u2', 'u3']),
  point: { lat: 22.35, lng: 91.83 },
  isDemo: false,
};

let ids = 0;
function donor(overrides: Partial<Candidate> = {}): Candidate {
  ids += 1;
  const id = String(ids).padStart(3, '0');
  return {
    donorProfileId: `dp${id}`,
    profileId: `p${id}`,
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
    lastActiveAt: NOW - HOUR,
    blocked: false,
    alertsToday: 0,
    alertsLast7Days: 0,
    alertCapPerDay: S.donorAlertCapPerDay,
    quietStart: S.quietHours.start,
    quietEnd: S.quietHours.end,
    urgentOverride: false,
    verifiedRequestsOnly: false,
    noShowAt: [],
    ...overrides,
  };
}

const NONE = new Set<string>();
const rank = (candidates: Candidate[], request: Partial<MatchRequest> = {}, finalWave = false, notified = NONE) =>
  rankCandidates(candidates, { ...REQUEST, ...request }, PLACES, S, NOW, { finalWave, alreadyNotified: notified });
const idsOf = (list: { donorProfileId: string }[]) => list.map((c) => c.donorProfileId);

describe('rankCandidates — order (PRD §5.3)', () => {
  it('same thana first, then neighbouring thanas (S-32), then the rest of the district', () => {
    const district = donor({ upazilaId: 'u4', lastActiveAt: NOW });
    const neighbour = donor({ upazilaId: 'u2', lastActiveAt: NOW - 30 * HOUR });
    const here = donor({ lastActiveAt: NOW - 50 * HOUR });
    const ranked = rank([district, neighbour, here]);
    expect(idsOf(ranked)).toEqual(idsOf([here, neighbour, district]));
    expect(ranked.map((c) => c.tier)).toEqual([0, 1, 2]);
    expect(ranked[0]?.km).toBe(0);
    expect(ranked[1]?.km).toBeCloseTo(5.56, 1);
  });

  it('inside a tier: active more recently (by day) first, then fewer alerts this week, then fewer no-shows', () => {
    const yesterday = donor({ lastActiveAt: NOW - 26 * HOUR });
    const busy = donor({ lastActiveAt: NOW - HOUR, alertsLast7Days: 4 });
    const rested = donor({ lastActiveAt: NOW - 3 * HOUR, alertsLast7Days: 1 });
    const oneNoShow = donor({ lastActiveAt: NOW - 2 * HOUR, alertsLast7Days: 1, noShowAt: [NOW - 5 * DAY] });
    expect(idsOf(rank([yesterday, busy, oneNoShow, rested]))).toEqual(idsOf([rested, oneNoShow, busy, yesterday]));
  });

  it('then nearest, then a stable id order', () => {
    const farther = donor({ upazilaId: 'u3', lastActiveAt: NOW });
    const nearer = donor({ upazilaId: 'u2', lastActiveAt: NOW });
    const twin = donor({ upazilaId: 'u2', lastActiveAt: NOW });
    const ranked = rank([twin, farther, nearer], { point: { lat: 22.39, lng: 91.83 } });
    expect(idsOf(ranked)).toEqual(idsOf([nearer, twin, farther]));
  });

  it('S-37: 2 no-shows in 90 days put a donor below everyone in the same tier, not below other tiers', () => {
    const penalised = donor({ noShowAt: [NOW - 10 * DAY, NOW - 20 * DAY], lastActiveAt: NOW });
    const old = donor({ noShowAt: [NOW - 100 * DAY, NOW - 120 * DAY, NOW - 5 * DAY], lastActiveAt: NOW - 40 * HOUR });
    const plain = donor({ lastActiveAt: NOW - 40 * HOUR });
    const neighbour = donor({ upazilaId: 'u2' });
    expect(idsOf(rank([penalised, old, neighbour, plain]))).toEqual(idsOf([plain, old, penalised, neighbour]));
  });

  it('final wave: compatible groups join, after exact donors of the same tier (S-11)', () => {
    const exact = donor({ bloodGroup: 'B+', lastActiveAt: NOW - 50 * HOUR });
    const oNeg = donor({ bloodGroup: 'O-' });
    const aPos = donor({ bloodGroup: 'A+' });
    const oNegNeighbour = donor({ bloodGroup: 'O-', upazilaId: 'u2' });
    expect(idsOf(rank([oNeg, aPos, exact]))).toEqual(idsOf([exact]));
    const final = rank([oNegNeighbour, oNeg, aPos, exact], {}, true);
    expect(idsOf(final)).toEqual(idsOf([exact, oNeg, oNegNeighbour]));
    expect(final.map((c) => c.exact)).toEqual([true, false, false]);
    expect(
      idsOf(
        rankCandidates([oNeg, exact], REQUEST, PLACES, { ...S, compatibleInFinalWave: false }, NOW, {
          finalWave: true,
          alreadyNotified: NONE,
        }),
      ),
    ).toEqual(idsOf([exact]));
  });
});

describe('verifiedOnlyApplies (Q-087)', () => {
  it('counts only while slip checks are on', () => {
    expect(verifiedOnlyApplies(true, true)).toBe(true);
    expect(verifiedOnlyApplies(true, false)).toBe(false);
    expect(verifiedOnlyApplies(false, true)).toBe(false);
    expect(verifiedOnlyApplies(false, false)).toBe(false);
  });
});

describe('recentNoShows', () => {
  it('counts only the S-37 window', () => {
    expect(recentNoShows([NOW - DAY, NOW - 89 * DAY, NOW - 91 * DAY, NOW + HOUR], NOW, S)).toBe(2);
    expect(recentNoShows([], NOW, S)).toBe(0);
  });
});

describe('rankCandidates — donor limits (S-20, S-21) and choices', () => {
  // 02:00 in Dhaka on 27 Nov 2026 — inside the default quiet hours 00:00–07:00.
  const NIGHT = Date.UTC(2026, 10, 26, 20, 0);
  const atNight = (candidates: Candidate[], request: Partial<MatchRequest> = {}) =>
    rankCandidates(candidates, { ...REQUEST, ...request }, PLACES, S, NIGHT, {
      finalWave: false,
      alreadyNotified: NONE,
    });

  it('the daily alert cap: a donor who already had their alerts today is skipped', () => {
    const full = donor({ alertsToday: 3 });
    const ownCap = donor({ alertsToday: 1, alertCapPerDay: 1 });
    const room = donor({ alertsToday: 2 });
    expect(idsOf(rank([full, ownCap, room]))).toEqual(idsOf([room]));
  });

  it('quiet hours: nobody at night, except "Now" requests for donors who allow urgent alerts', () => {
    const plain = donor();
    const urgentOk = donor({ urgentOverride: true });
    expect(atNight([plain, urgentOk])).toEqual([]);
    expect(idsOf(atNight([plain, urgentOk], { urgency: 'now' }))).toEqual(idsOf([urgentOk]));
    expect(atNight([donor({ quietStart: '23:00', quietEnd: '01:00' })])).toHaveLength(1);
    expect(idsOf(rank([plain]))).toEqual(idsOf([plain]));
  });

  it('blocked either way, and "verified requests only" waits for a slip-verified request', () => {
    const blocked = donor({ blocked: true });
    const picky = donor({ verifiedRequestsOnly: true });
    const open = donor();
    expect(idsOf(rank([blocked, picky, open]))).toEqual(idsOf([open]));
    expect(idsOf(rank([blocked, picky, open], { verified: true }))).toEqual(idsOf([picky, open]));
  });
});

describe('rankCandidates — who is left out (PRD §5.3)', () => {
  it('"Any group" alerts every group; "Not sure" alerts nobody', () => {
    const all = (['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const).map((g) => donor({ bloodGroup: g }));
    expect(rank(all, { bloodGroup: 'any' })).toHaveLength(8);
    expect(rank(all, { bloodGroup: 'not_sure' })).toEqual([]);
    expect(rank([donor({ bloodGroup: 'unknown' })], { bloodGroup: 'any' })).toEqual([]);
  });

  it('practice and real never meet', () => {
    const practice = donor({ isDemo: true });
    const real = donor();
    expect(idsOf(rank([practice, real]))).toEqual(idsOf([real]));
    expect(idsOf(rank([practice, real], { isDemo: true }))).toEqual(idsOf([practice]));
  });

  it('not live, paused or not available', () => {
    expect(
      rank([donor({ live: false }), donor({ availability: 'paused' }), donor({ availability: 'unavailable' })]),
    ).toEqual([]);
  });

  it('never the requester themself, never a donor already alerted', () => {
    const self = donor({ profileId: 'requester' });
    const told = donor();
    const fresh = donor();
    expect(idsOf(rank([self, told, fresh], {}, false, new Set([told.donorProfileId])))).toEqual(idsOf([fresh]));
  });

  it('the exact group only before the final wave; platelets only to opted-in donors, exact group', () => {
    expect(rank([donor({ bloodGroup: 'O-' })])).toEqual([]);
    const optedIn = donor({ plateletOptIn: true });
    const notOptedIn = donor();
    const oNegOptedIn = donor({ bloodGroup: 'O-', plateletOptIn: true });
    expect(idsOf(rank([optedIn, notOptedIn, oNegOptedIn], { component: 'platelets' }, true))).toEqual(idsOf([optedIn]));
  });

  it('same district only, and inside the donor’s own travel range', () => {
    const otherDistrict = donor({ districtId: 'd2' });
    const thanaOnlyHere = donor({ travelRange: 'thana', upazilaId: 'u1' });
    const thanaOnlyElsewhere = donor({ travelRange: 'thana', upazilaId: 'u2' });
    const districtWide = donor({ upazilaId: 'u3' });
    expect(idsOf(rank([otherDistrict, thanaOnlyHere, thanaOnlyElsewhere, districtWide]))).toEqual(
      idsOf([thanaOnlyHere, districtWide]),
    );
  });

  it('eligible today: age 18–65 on the day, and the donation interval passed', () => {
    const tooYoung = donor({ dateOfBirth: '2009-01-01' });
    const tooOld = donor({ dateOfBirth: '1950-01-01' });
    const recent = donor({ neverDonated: false, lastDonationDate: '2026-11-01', lastDonationType: 'whole_blood' });
    const rested = donor({ neverDonated: false, lastDonationDate: '2026-06-01', lastDonationType: 'whole_blood' });
    expect(idsOf(rank([tooYoung, tooOld, recent, rested]))).toEqual(idsOf([rested]));
  });

  it('a donor whose thana is missing from the places table is skipped, not guessed', () => {
    expect(rank([donor({ upazilaId: 'nowhere', travelRange: 'district' })])).toEqual([]);
  });
});
