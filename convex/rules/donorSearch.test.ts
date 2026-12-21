import { describe, expect, it } from 'vitest';

import {
  askRefusal,
  compareResults,
  eligibleNow,
  inResults,
  lastActiveHour,
  searchableGroup,
  searchableGroups,
  type ResultOrder,
  type SearchDonor,
  type SearchRequest,
} from './donorSearch';
import { defaultSettings } from './settings';

const S = defaultSettings();
const NOON = Date.UTC(2026, 10, 29, 6, 0); // 12:00 in Dhaka
const NIGHT = Date.UTC(2026, 10, 28, 20, 0); // 02:00 in Dhaka

const donor = (overrides: Partial<SearchDonor> = {}): SearchDonor => ({
  gender: 'male',
  neverDonated: true,
  bloodGroup: 'B+',
  live: true,
  availability: 'available',
  plateletOptIn: false,
  dateOfBirth: '1995-03-01',
  districtId: 'ctg',
  upazilaId: 'kotwali',
  travelRange: 'district',
  verifiedRequestsOnly: false,
  alertsToday: 0,
  alertCapPerDay: 3,
  quietStart: '00:00',
  quietEnd: '07:00',
  urgentOverride: false,
  ...overrides,
});

const request: SearchRequest = {
  component: 'whole_blood',
  urgency: 'today',
  verified: false,
  districtId: 'ctg',
  upazilaId: 'kotwali',
};

const switches = { availableNow: true, eligibleNow: true, platelets: false };

describe('searchableGroups (PRD §5.2)', () => {
  it('whole blood: the exact group and every red-cell-compatible group', () => {
    expect(searchableGroups('B+', 'whole_blood')).toEqual(['B+', 'B-', 'O+', 'O-']);
    expect(searchableGroups('O-', 'whole_blood')).toEqual(['O-']);
    expect(searchableGroups('AB+', 'whole_blood')).toHaveLength(8);
  });

  it('platelets: the exact group only', () => {
    expect(searchableGroups('B+', 'platelets')).toEqual(['B+']);
  });

  it('"Any group" and "Not sure": every group', () => {
    expect(searchableGroups('any', 'whole_blood')).toHaveLength(8);
    expect(searchableGroups('not_sure', 'platelets')).toHaveLength(8);
  });

  it('searchableGroup: a donor of an unknown group never', () => {
    expect(searchableGroup('O-', 'B+', 'whole_blood')).toBe(true);
    expect(searchableGroup('A+', 'B+', 'whole_blood')).toBe(false);
    expect(searchableGroup('unknown', 'any', 'whole_blood')).toBe(false);
  });
});

describe('inResults', () => {
  it('live donors only; the switches narrow the list', () => {
    expect(inResults(donor(), request, switches, NOON, S)).toBe(true);
    expect(inResults(donor({ live: false }), request, { ...switches, availableNow: false }, NOON, S)).toBe(false);

    const paused = donor({ availability: 'paused' });
    expect(inResults(paused, request, switches, NOON, S)).toBe(false);
    expect(inResults(paused, request, { ...switches, availableNow: false }, NOON, S)).toBe(true);

    const recent = donor({ neverDonated: false, lastDonationDate: '2026-11-01', lastDonationType: 'whole_blood' });
    expect(inResults(recent, request, switches, NOON, S)).toBe(false);
    expect(inResults(recent, request, { ...switches, eligibleNow: false }, NOON, S)).toBe(true);

    expect(inResults(donor(), request, { ...switches, platelets: true }, NOON, S)).toBe(false);
    expect(inResults(donor({ plateletOptIn: true }), request, { ...switches, platelets: true }, NOON, S)).toBe(true);
  });

  it('eligibility follows the component asked for', () => {
    // 19 days after platelets: platelets again after S-06 (14), whole blood after S-07 (set to 30 here).
    const rules = { ...S, intervalPlateletToWholeDays: 30 };
    const afterPlatelets = donor({ neverDonated: false, lastDonationDate: '2026-11-10', lastDonationType: 'platelets' });
    expect(eligibleNow(afterPlatelets, 'platelets', NOON, rules)).toBe(true);
    expect(eligibleNow(afterPlatelets, 'whole_blood', NOON, rules)).toBe(false);
    expect(eligibleNow(donor({ dateOfBirth: '1955-01-01' }), 'whole_blood', NOON, S)).toBe(false);
  });
});

describe('askRefusal — the donor’s own choices, as for a wave (PRD §5.3)', () => {
  it('null when nothing stands in the way', () => {
    expect(askRefusal(donor(), request, NOON, S)).toBeNull();
  });

  it('names the first reason', () => {
    expect(askRefusal(donor({ availability: 'unavailable' }), request, NOON, S)).toBe('not_available');
    expect(askRefusal(donor({ live: false }), request, NOON, S)).toBe('not_available');
    expect(askRefusal(donor(), { ...request, component: 'platelets' }, NOON, S)).toBe('platelets');
    const recent = donor({ neverDonated: false, lastDonationDate: '2026-11-01' });
    expect(askRefusal(recent, request, NOON, S)).toBe('not_eligible');
    expect(askRefusal(donor({ verifiedRequestsOnly: true }), request, NOON, S)).toBe('verified_only');
    expect(askRefusal(donor({ verifiedRequestsOnly: true }), { ...request, verified: true }, NOON, S)).toBeNull();
    expect(askRefusal(donor({ alertsToday: 3 }), request, NOON, S)).toBe('alert_cap');
  });

  it('travel range: a thana-only donor for their own thana, a district donor for their own district', () => {
    const thanaOnly = donor({ travelRange: 'thana', upazilaId: 'panchlaish' });
    expect(askRefusal(thanaOnly, request, NOON, S)).toBe('travel');
    expect(askRefusal(thanaOnly, { ...request, upazilaId: 'panchlaish' }, NOON, S)).toBeNull();
    expect(askRefusal(donor({ districtId: 'cox' }), request, NOON, S)).toBe('travel');
  });

  it('quiet hours, unless the request is for now and the donor allows urgent alerts', () => {
    expect(askRefusal(donor(), request, NIGHT, S)).toBe('quiet_hours');
    expect(askRefusal(donor(), { ...request, urgency: 'now' }, NIGHT, S)).toBe('quiet_hours');
    expect(askRefusal(donor({ urgentOverride: true }), { ...request, urgency: 'now' }, NIGHT, S)).toBeNull();
  });
});

describe('result order', () => {
  const row = (id: string, overrides: Partial<ResultOrder> = {}): ResultOrder => ({
    donorProfileId: id,
    canAsk: true,
    eligible: true,
    exact: true,
    lastActive: 100,
    ...overrides,
  });

  it('askable, eligible, exact group, most recently active, then id', () => {
    const rows = [
      row('g'),
      row('f', { lastActive: 200 }),
      row('e', { exact: false, lastActive: 900 }),
      row('d', { eligible: false, canAsk: false, lastActive: 900 }),
      row('c', { canAsk: false, lastActive: 900 }),
      row('a'),
    ];
    expect(rows.sort(compareResults).map((r) => r.donorProfileId)).toEqual(['f', 'a', 'g', 'e', 'c', 'd']);
  });

  it('last active is kept to the hour', () => {
    const at = Date.UTC(2026, 10, 29, 6, 47, 12);
    expect(lastActiveHour(at)).toBe(Date.UTC(2026, 10, 29, 6, 0));
  });
});
