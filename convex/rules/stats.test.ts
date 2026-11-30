import { describe, expect, it } from 'vitest';

import {
  addDutySample,
  campaignTotals,
  coverageOf,
  daysEndingWith,
  dhakaHour,
  funnelOf,
  lastFinishedDay,
  median,
  mergeRequests,
  perDay,
  poolOf,
  speedOf,
  summariseDay,
  summariseRequests,
  type RequestFacts,
  type StatEvent,
} from './stats';

const T0 = Date.UTC(2026, 11, 3, 4, 0, 0); // 10:00 Dhaka, 3 Dec 2026
const s = (n: number) => n * 1000;
const min = (n: number) => n * 60_000;

/**
 * Hand-counted fixture (three requests):
 * - r1 "Now" in the pilot district: published T0, wave 1 after 40 s, opened, accepted after 10 min, contact shared,
 *   requester reports "donated", donor confirms "donated", closed fulfilled.
 * - r2 "Today": published T0+1 min, wave 1 after 20 s (size 3), opened, accepted after 30 min, contact shared, donor
 *   answers "not yet" — an answer, not a donation.
 * - r3 "Now" outside the pilot: published T0+2 min, wave 1 after 60 s with nobody to alert (size 0), never more.
 * Hand count: published 3 · notified 2 · opened 2 · accepted 2 · contact 2 · reported 1 · confirmed 1;
 * response rate 2 of 2 shared = 100 %; first-wave median of 20, 40, 60 s = 40 s; first acceptance (Now in pilot: r1)
 * = 10 min; donations 1; fulfilled 1.
 */
const FIXTURE: StatEvent[] = [
  { name: 'request_published', at: T0, requestId: 'r1' },
  { name: 'wave_sent', at: T0 + s(40), requestId: 'r1', props: { n: 1, size: 5 } },
  { name: 'notification_sent', at: T0 + s(41), requestId: 'r1', props: { template: 'NTF-01', channel: 'push' } },
  { name: 'notification_opened', at: T0 + min(2), requestId: 'r1', props: { wave: 1 } },
  { name: 'donor_accepted', at: T0 + min(10), requestId: 'r1', props: { wave: 1 } },
  { name: 'contact_shared', at: T0 + min(10), requestId: 'r1', props: { mode: 'mutual' } },
  { name: 'request_published', at: T0 + min(1), requestId: 'r2' },
  { name: 'wave_sent', at: T0 + min(1) + s(20), requestId: 'r2', props: { n: 1, size: 3 } },
  { name: 'wave_sent', at: T0 + min(6), requestId: 'r2', props: { n: 2, size: 4 } },
  { name: 'notification_opened', at: T0 + min(7), requestId: 'r2', props: { wave: 2 } },
  { name: 'notification_opened', at: T0 + min(8), requestId: 'r2', props: { wave: 2 } },
  { name: 'donor_accepted', at: T0 + min(31), requestId: 'r2', props: { wave: 2 } },
  { name: 'contact_shared', at: T0 + min(31), requestId: 'r2', props: { mode: 'donor_calls' } },
  { name: 'request_published', at: T0 + min(2), requestId: 'r3' },
  { name: 'wave_sent', at: T0 + min(3), requestId: 'r3', props: { n: 1, size: 0 } },
  { name: 'donation_reported_by_requester', at: T0 + min(120), requestId: 'r1', props: { outcome: 'donated' } },
  {
    name: 'donation_confirmed_by_donor',
    at: T0 + min(130),
    requestId: 'r1',
    props: { outcome: 'donated', was: 'none' },
  },
  {
    name: 'donation_confirmed_by_donor',
    at: T0 + min(140),
    requestId: 'r2',
    props: { outcome: 'not_yet', was: 'none' },
  },
  { name: 'request_closed', at: T0 + min(150), requestId: 'r1', props: { reason: 'fulfilled' } },
  { name: 'profile_completed', at: T0, props: { underage: false, campaign: true } },
  { name: 'profile_completed', at: T0, props: { underage: true } },
  { name: 'donor_profile_live', at: T0, props: { bloodGroup: 'O+' } },
];

const FACTS = new Map<string, RequestFacts>([
  ['r1', { urgencyNow: true, inPilot: true }],
  ['r2', { urgencyNow: false, inPilot: true }],
  ['r3', { urgencyNow: true, inPilot: false }],
]);

describe('the hand-counted fixture', () => {
  const summary = summariseRequests(FIXTURE, FACTS);

  it('gives the funnel and the confirmation response rate', () => {
    expect(funnelOf(summary)).toEqual({
      steps: {
        published: 3,
        notified: 2,
        opened: 2,
        accepted: 2,
        contactShared: 2,
        reportedByRequester: 1,
        confirmedByDonor: 1,
      },
      responseRatePct: 100,
    });
  });

  it('gives the speed medians', () => {
    expect(speedOf(summary)).toEqual({ firstWaveSec: 40, firstAcceptMin: 10, firstWaveCount: 3, firstAcceptCount: 1 });
  });

  it('counts donations and fulfilled requests', () => {
    expect(summary.donations).toBe(1);
    expect(summary.fulfilled).toBe(1);
    expect(summary.nowInPilot).toEqual(['r1']);
  });

  it('a day summary adds registrations (adults only), campaigns and new donors', () => {
    const day = summariseDay('2026-12-03', FIXTURE, FACTS, ['CU-01', undefined, 'CU-01', 'CMC']);
    expect(day.registrations).toBe(1);
    expect(day.newDonors).toBe(1);
    expect(day.campaignSignups).toEqual([
      ['CU-01', 2],
      ['CMC', 1],
    ]);
    expect(day.day).toBe('2026-12-03');
  });
});

describe('summariseRequests details', () => {
  it('a changed donor answer moves the donation count both ways', () => {
    const events: StatEvent[] = [
      { name: 'donation_confirmed_by_donor', at: 1, requestId: 'a', props: { outcome: 'not_yet', was: 'none' } },
      { name: 'donation_confirmed_by_donor', at: 2, requestId: 'a', props: { outcome: 'donated', was: 'not_yet' } },
      { name: 'donation_confirmed_by_donor', at: 3, requestId: 'b', props: { outcome: 'donated', was: 'none' } },
      {
        name: 'donation_confirmed_by_donor',
        at: 4,
        requestId: 'b',
        props: { outcome: 'did_not_donate', was: 'donated' },
      },
      { name: 'donation_confirmed_by_donor', at: 5, requestId: 'c', props: { outcome: 'donated', was: 'donated' } },
    ];
    expect(summariseRequests(events, new Map()).donations).toBe(2 - 1);
  });

  it('answers recorded before `was` existed take the previous answer from the same request', () => {
    const events: StatEvent[] = [
      { name: 'donation_confirmed_by_donor', at: 1, requestId: 'a', props: { outcome: 'donated', changed: false } },
      {
        name: 'donation_confirmed_by_donor',
        at: 2,
        requestId: 'a',
        props: { outcome: 'did_not_donate', changed: true },
      },
      { name: 'donation_confirmed_by_donor', at: 3, requestId: 'b', props: { outcome: 'not_yet', changed: false } },
      { name: 'donation_confirmed_by_donor', at: 4, requestId: 'b', props: { outcome: 'donated', changed: true } },
      { name: 'donation_confirmed_by_donor', at: 5, requestId: 'b', props: { outcome: 'donated', changed: true } },
    ];
    expect(summariseRequests(events, new Map()).donations).toBe(1);
  });

  it('a volunteer asking a donor counts as notified; an event without a request only counts totals', () => {
    const out = summariseRequests(
      [
        { name: 'volunteer_asked_donor', at: 1, requestId: 'a' },
        { name: 'request_closed', at: 2, props: { reason: 'fulfilled' } },
        { name: 'request_closed', at: 3, requestId: 'a', props: { reason: 'expired' } },
        { name: 'donation_reported_by_requester', at: 4, requestId: 'a', props: { outcome: 'did_not_donate' } },
        { name: 'wave_sent', at: 5, requestId: 'a' },
      ],
      new Map(),
    );
    expect(out.steps.notified).toEqual(['a']);
    expect(out.steps.reportedByRequester).toEqual([]);
    expect(out.answered).toEqual(['a']);
    expect(out.fulfilled).toBe(1);
  });

  it('keeps the earliest time when an event repeats, and a request without facts is never "Now in the pilot"', () => {
    const out = summariseRequests(
      [
        { name: 'request_published', at: 50, requestId: 'a' },
        { name: 'request_published', at: 10, requestId: 'a' },
        { name: 'request_published', at: 60, requestId: 'a' },
        { name: 'donor_accepted', at: 90, requestId: 'a' },
        { name: 'donor_accepted', at: 70, requestId: 'a' },
      ],
      new Map(),
    );
    expect(out.published).toEqual([['a', 10]]);
    expect(out.firstAccept).toEqual([['a', 70]]);
    expect(out.nowInPilot).toEqual([]);
  });
});

describe('mergeRequests', () => {
  it('joins days: earliest times, union of steps, sums of counts', () => {
    const day1 = summariseRequests(FIXTURE.slice(0, 6), FACTS);
    const day2 = summariseRequests(FIXTURE.slice(6), FACTS);
    const merged = mergeRequests([day1, day2]);
    expect(funnelOf(merged)).toEqual(funnelOf(summariseRequests(FIXTURE, FACTS)));
    expect(speedOf(merged)).toEqual(speedOf(summariseRequests(FIXTURE, FACTS)));
    expect(merged.donations).toBe(1);
    expect(merged.fulfilled).toBe(1);
    expect(mergeRequests([day1, day1]).published).toEqual(day1.published);
    const later = { ...day1, published: [['r1', T0 - 5] as [string, number]], firstWave: [], firstAccept: [] };
    expect(mergeRequests([day1, later]).published).toEqual([['r1', T0 - 5]]);
  });

  it('a step reached by a request published before the window is not counted', () => {
    const out = summariseRequests([{ name: 'donor_accepted', at: 1, requestId: 'old' }], new Map());
    expect(funnelOf(out).steps.accepted).toBe(0);
    expect(funnelOf(out).responseRatePct).toBeNull();
    expect(speedOf(out)).toEqual({ firstWaveSec: null, firstAcceptMin: null, firstWaveCount: 0, firstAcceptCount: 0 });
  });
});

describe('median', () => {
  it('middle value, mean of the two middles, null for none', () => {
    expect(median([])).toBeNull();
    expect(median([5])).toBe(5);
    expect(median([9, 1, 5])).toBe(5);
    expect(median([1, 2, 3, 10])).toBe(2.5);
  });
});

describe('poolOf', () => {
  const now = T0;
  it('counts live donors by group, available now, and freshness', () => {
    const pool = poolOf(
      [
        { bloodGroup: 'O+', availability: 'available', eligibleFrom: 0, availabilityConfirmedAt: now },
        { bloodGroup: 'O+', availability: 'available', eligibleFrom: now + 1, availabilityConfirmedAt: now },
        { bloodGroup: 'O+', availability: 'paused', eligibleFrom: 0, availabilityConfirmedAt: now - 91 * 86_400_000 },
        {
          bloodGroup: 'AB-',
          availability: 'available',
          eligibleFrom: now,
          availabilityConfirmedAt: now - 89 * 86_400_000,
        },
        { bloodGroup: 'unknown', availability: 'available', eligibleFrom: 0, availabilityConfirmedAt: now },
      ],
      now,
      90,
    );
    expect(pool.live).toBe(5);
    expect(pool.availableNow).toBe(3);
    expect(pool.freshnessPct).toBe(80);
    expect(pool.byGroup.find((g) => g.group === 'O+')).toEqual({ group: 'O+', live: 3, availableNow: 1 });
    expect(pool.byGroup.find((g) => g.group === 'AB-')).toEqual({ group: 'AB-', live: 1, availableNow: 1 });
    expect(pool.byGroup.map((g) => g.group)).toEqual(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']);
  });

  it('no donors → zeros and no freshness', () => {
    expect(poolOf([], now, 90)).toMatchObject({ live: 0, availableNow: 0, freshnessPct: null });
  });
});

describe('volunteer coverage (Q-062)', () => {
  it('keeps the highest sample per hour', () => {
    let hours = addDutySample(undefined, 10, 2);
    expect(hours).toHaveLength(24);
    expect(hours[10]).toBe(2);
    expect(hours[9]).toBeNull();
    hours = addDutySample(hours, 10, 1);
    expect(hours[10]).toBe(2);
    hours = addDutySample(hours, 11, 0);
    expect(hours[11]).toBe(0);
  });

  it('counts covered days out of sampled days; unsampled hours are "no data"', () => {
    const empty = Array.from({ length: 24 }, () => null);
    const day1 = { day: 'a', hours: empty.map((_, h) => (h === 10 ? 1 : h === 11 ? 0 : null)) };
    const day2 = { day: 'b', hours: empty.map((_, h) => (h === 10 ? 0 : null)) };
    const coverage = coverageOf([day1, day2]);
    expect(coverage[10]).toEqual({ hour: 10, sampledDays: 2, coveredDays: 1 });
    expect(coverage[11]).toEqual({ hour: 11, sampledDays: 1, coveredDays: 0 });
    expect(coverage[3]).toEqual({ hour: 3, sampledDays: 0, coveredDays: 0 });
    expect(coverageOf([{ day: 'c', hours: [] }])[0]).toEqual({ hour: 0, sampledDays: 0, coveredDays: 0 });
  });

  it('reads the hour in Dhaka time', () => {
    expect(dhakaHour(T0)).toBe(10);
    expect(dhakaHour(Date.UTC(2026, 11, 3, 18, 30))).toBe(0);
  });
});

describe('days', () => {
  it('lists the days ending with a day, and the last finished day', () => {
    expect(daysEndingWith('2026-12-03', 3)).toEqual(['2026-12-01', '2026-12-02', '2026-12-03']);
    expect(lastFinishedDay(T0)).toBe('2026-12-02');
    expect(lastFinishedDay(Date.UTC(2026, 11, 2, 18, 0))).toBe('2026-12-02'); // 00:00 Dhaka on 3 Dec
  });

  it('per-day values with zeros for missing days, and campaign totals', () => {
    const a = summariseDay('2026-12-01', [{ name: 'donor_profile_live', at: 1 }], new Map(), ['X']);
    const b = summariseDay('2026-12-03', [], new Map(), ['X', 'Y', 'Y']);
    expect(perDay(daysEndingWith('2026-12-03', 3), [a, b], (d) => d.newDonors)).toEqual([
      { day: '2026-12-01', n: 1 },
      { day: '2026-12-02', n: 0 },
      { day: '2026-12-03', n: 0 },
    ]);
    expect(campaignTotals([a, b])).toEqual([
      { code: 'X', n: 2 },
      { code: 'Y', n: 2 },
    ]);
  });
});
