import { describe, expect, it } from 'vitest';

import type { DaySummary, RequestSummary } from './stats';
import { redact } from './redaction';
import { lastWeekStart, parseSummaryReply, summaryInput, SUMMARY_TEXT_MAX, weekDays, weekNumbers } from './weekly';

const MIN = 60_000;
/** 09:00 Dhaka (03:00 UTC) on a date. */
const dhakaNine = (date: string) => Date.parse(`${date}T03:00:00Z`);

function requests(changes: Partial<RequestSummary> = {}): RequestSummary {
  return {
    published: [],
    nowInPilot: [],
    firstWave: [],
    firstAccept: [],
    steps: { notified: [], opened: [], accepted: [], contactShared: [], reportedByRequester: [], confirmedByDonor: [] },
    answered: [],
    donations: 0,
    fulfilled: 0,
    ...changes,
  };
}

function day(date: string, changes: Partial<DaySummary> = {}): DaySummary {
  return { day: date, real: requests(), registrations: 0, campaignSignups: [], newDonors: 0, ...changes };
}

describe('lastWeekStart / weekDays', () => {
  it('is the Monday of the last finished Monday–Sunday week (Dhaka dates)', () => {
    // 2026-12-07 is a Monday.
    expect(lastWeekStart(dhakaNine('2026-12-07'))).toBe('2026-11-30');
    expect(lastWeekStart(dhakaNine('2026-12-13'))).toBe('2026-11-30'); // Sunday: that week is not finished
    expect(lastWeekStart(dhakaNine('2026-12-14'))).toBe('2026-12-07');
    // 23:30 UTC on Sunday the 6th is already Monday the 7th in Dhaka.
    expect(lastWeekStart(Date.parse('2026-12-06T23:30:00Z'))).toBe('2026-11-30');
    expect(weekDays('2026-11-30')).toEqual([
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
      '2026-12-06',
    ]);
  });
});

describe('weekNumbers', () => {
  it('adds up the week’s days only; a missing day counts as nothing', () => {
    const t0 = Date.parse('2026-12-01T05:00:00Z');
    const summaries = [
      day('2026-11-29', { registrations: 50, newDonors: 50 }), // the week before
      day('2026-12-01', {
        real: requests({
          published: [
            ['r1', t0],
            ['r2', t0],
          ],
          nowInPilot: ['r1', 'r2'],
          firstAccept: [
            ['r1', t0 + 4 * MIN],
            ['r2', t0 + 10 * MIN],
          ],
          steps: {
            notified: ['r1', 'r2'],
            opened: ['r1', 'r2'],
            accepted: ['r1', 'r2'],
            contactShared: ['r1'],
            reportedByRequester: [],
            confirmedByDonor: [],
          },
          donations: 1,
          fulfilled: 1,
        }),
        registrations: 3,
        newDonors: 2,
        campaignSignups: [['CU-2026', 4]],
      }),
      day('2026-12-04', {
        real: requests({ published: [['r3', t0 + 3 * 86_400_000]] }),
        registrations: 1,
        campaignSignups: [
          ['CU-2026', 1],
          ['CMC', 2],
        ],
      }),
    ];
    expect(weekNumbers(weekDays('2026-11-30'), summaries)).toEqual({
      requests: 3,
      accepted: 2,
      donations: 1,
      fulfilled: 1,
      firstAcceptMin: 7,
      registrations: 4,
      newDonors: 2,
      campaignSignups: 7,
    });
  });

  it('a quiet week is all zeros, with no median time', () => {
    expect(weekNumbers(weekDays('2026-11-30'), [])).toEqual({
      requests: 0,
      accepted: 0,
      donations: 0,
      fulfilled: 0,
      firstAcceptMin: null,
      registrations: 0,
      newDonors: 0,
      campaignSignups: 0,
    });
  });
});

describe('parseSummaryReply', () => {
  it('takes {en, bn}, trimmed and cut to the limit', () => {
    expect(parseSummaryReply('{"en": " A good week. ", "bn": "ভালো সপ্তাহ।"}')).toEqual({
      en: 'A good week.',
      bn: 'ভালো সপ্তাহ।',
    });
    const long = parseSummaryReply(JSON.stringify({ en: 'x'.repeat(SUMMARY_TEXT_MAX + 50), bn: 'y' }));
    expect(long?.en).toHaveLength(SUMMARY_TEXT_MAX);
  });

  it('anything else is no text', () => {
    for (const reply of ['', 'not json', '[]', 'null', '{"en": "A"}', '{"en": "A", "bn": 3}', '{"en": " ", "bn": "B"}'])
      expect(parseSummaryReply(reply), reply).toBeNull();
  });
});

describe('summaryInput (the AI’s whole input)', () => {
  it('the dates and each number with the week before; nothing redact() would take out', () => {
    const numbers = {
      requests: 12,
      accepted: 9,
      donations: 7,
      fulfilled: 6,
      firstAcceptMin: 11,
      registrations: 40,
      newDonors: 25,
      campaignSignups: 3,
    };
    const input = summaryInput({ week: '2026-11-30', numbers, previous: { ...numbers, firstAcceptMin: null } });
    expect(input).toBe(
      [
        'Week: 2026-11-30 to 2026-12-06 (the week before in brackets)',
        'Requests posted: 12 (12)',
        'Requests where a donor said "I can help": 9 (9)',
        'Donations confirmed by donors: 7 (7)',
        'Requests closed as fulfilled: 6 (6)',
        'Median minutes to the first "I can help" (urgent requests in the pilot district): 11 (none)',
        'New members: 40 (40)',
        'New donors: 25 (25)',
        'Campus drive sign-ups: 3 (3)',
      ].join('\n'),
    );
    expect(redact(input).text).toBe(input);
  });
});
