/**
 * Weekly summary (F-908, US-A10, Q-092; switch `weeklySummary`): the Monday job takes the last week's numbers from the
 * stats job's day summaries, asks the AI to word them only when allowed (numbers alone, redacted), keeps 12 weeks,
 * and shows the newest on the dashboard to real admins. The Gemini call is mocked — no test talks to Google.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { api, internal } from './_generated/api';
import { readAppError } from './_lib/errors';
import { generateJson } from './ai/gemini';
import { SUMMARY_SYSTEM_PROMPT } from './ai/prompts';
import { pacificDate } from './rules/aiQuota';
import { defaultSettings } from './rules/settings';
import type { DaySummary, RequestSummary } from './rules/stats';
import { insertProfile, makeT, signIn, type T } from './test.setup';

vi.mock('./ai/gemini', () => ({ generateJson: vi.fn() }));
const gemini = vi.mocked(generateJson);

/** Monday 7 Dec 2026, 09:00 in Dhaka (03:00 UTC) — the summary of 30 Nov – 6 Dec. */
const MONDAY = Date.UTC(2026, 11, 7, 3, 0);
const MODEL = 'gemini-3.5-flash-lite';

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(MONDAY);
  vi.stubEnv('GEMINI_API_KEY', 'test-key');
  gemini.mockReset();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

const setSetting = (t: T, key: string, value: unknown) =>
  t.run(async (ctx) => {
    const row = await ctx.db
      .query('settings')
      .withIndex('by_key', (q) => q.eq('key', key))
      .unique();
    if (row) await ctx.db.patch(row._id, { value });
    else await ctx.db.insert('settings', { key, value });
  });

function requests(published: [string, number][] = []): RequestSummary {
  return {
    published,
    nowInPilot: [],
    firstWave: [],
    firstAccept: [],
    steps: { notified: [], opened: [], accepted: [], contactShared: [], reportedByRequester: [], confirmedByDonor: [] },
    answered: [],
    donations: 0,
    fulfilled: 0,
  };
}
const day = (date: string, changes: Partial<DaySummary> = {}): DaySummary => ({
  day: date,
  real: requests(),
  registrations: 0,
  campaignSignups: [],
  newDonors: 0,
  ...changes,
});

/** The switch on and a stats history: 3 sign-ups the week before, 2 requests and 5 sign-ups last week. */
async function setup(on = true) {
  const t = makeT();
  await setSetting(t, 'features', { ...defaultSettings().features, weeklySummary: on });
  const t0 = Date.UTC(2026, 11, 2, 5, 0);
  const days = [
    day('2026-11-25', { registrations: 3 }),
    day('2026-12-02', {
      real: requests([
        ['r1', t0],
        ['r2', t0],
      ]),
      registrations: 5,
      newDonors: 1,
    }),
  ];
  await t.run((ctx) =>
    ctx.db.insert('dailyRollups', {
      metric: 'stats_history',
      day: 'all',
      dims: { days, throughDay: '2026-12-06' },
      value: 2,
    }),
  );
  return t;
}

const weeks = (t: T) =>
  t.run(async (ctx) =>
    (
      await ctx.db
        .query('dailyRollups')
        .withIndex('by_metric_day', (q) => q.eq('metric', 'weekly_summary'))
        .collect()
    ).map((row) => row.day),
  );
const aiCalls = (t: T) => t.run((ctx) => ctx.db.query('aiCalls').collect());

async function admin(t: T, isDemo = false) {
  const { as, userId } = await signIn(t, isDemo ? 'practice-admin@example.com' : 'admin@example.com');
  await insertProfile(t, userId, { role: 'admin', isDemo });
  return as;
}

describe('ai.weekly.run', () => {
  it('does nothing while the switch is off', async () => {
    const t = await setup(false);
    await t.action(internal.ai.weekly.run, {});
    expect(await weeks(t)).toEqual([]);
    expect(gemini).not.toHaveBeenCalled();
  });

  it('words last week’s numbers with the AI: the numbers alone go out; logged', async () => {
    const t = await setup();
    gemini.mockResolvedValue({ ok: true, text: '{"en": "Two requests came in.", "bn": "দুটি অনুরোধ এসেছে।"}' });
    await t.action(internal.ai.weekly.run, {});

    expect(gemini).toHaveBeenCalledTimes(1);
    const [key, model, payload] = gemini.mock.calls[0]!;
    expect([key, model, payload.systemInstruction]).toEqual(['test-key', MODEL, SUMMARY_SYSTEM_PROMPT]);
    expect(payload.contents).toBe(
      [
        'Week: 2026-11-30 to 2026-12-06 (the week before in brackets)',
        'Requests posted: 2 (0)',
        'Requests where a donor said "I can help": 0 (0)',
        'Donations confirmed by donors: 0 (0)',
        'Requests closed as fulfilled: 0 (0)',
        'Median minutes to the first "I can help" (urgent requests in the pilot district): none (none)',
        'New members: 5 (3)',
        'New donors: 1 (0)',
        'Campus drive sign-ups: 0 (0)',
      ].join('\n'),
    );

    const as = await admin(t);
    const latest = await as.query(api.weekly.latest, {});
    expect(latest?.summary).toMatchObject({
      week: '2026-11-30',
      numbers: { requests: 2, registrations: 5, newDonors: 1, firstAcceptMin: null },
      previous: { requests: 0, registrations: 3 },
      text: { en: 'Two requests came in.', bn: 'দুটি অনুরোধ এসেছে।' },
    });
    expect(await aiCalls(t)).toMatchObject([{ feature: 'summary', model: MODEL, ok: true, isDemo: false }]);
    const quota = await t.run((ctx) => ctx.db.query('aiQuota').collect());
    expect(quota.map((q) => q.count)).toEqual([1]);
  });

  it('numbers alone when the AI is switched off, over the cut-off, failing or without a key', async () => {
    const t = await setup();
    const as = await admin(t);
    const textOf = async () => (await as.query(api.weekly.latest, {}))?.summary?.text;

    await setSetting(t, 'ai.features', { ...defaultSettings()['ai.features'], summary: false });
    await t.action(internal.ai.weekly.run, {});
    expect(gemini).not.toHaveBeenCalled();
    expect(await textOf()).toBeNull();

    await setSetting(t, 'ai.features', defaultSettings()['ai.features']);
    // 80 % of the day's 500 free calls: the summary steps aside (PRD §6.3).
    await t.run((ctx) => ctx.db.insert('aiQuota', { day: pacificDate(MONDAY), model: MODEL, count: 400 }));
    await t.action(internal.ai.weekly.run, {});
    expect(gemini).not.toHaveBeenCalled();

    await t.run(async (ctx) => {
      for (const row of await ctx.db.query('aiQuota').collect()) await ctx.db.delete(row._id);
    });
    gemini.mockResolvedValue({ ok: false, kind: 'timeout' });
    await t.action(internal.ai.weekly.run, {});
    expect(await textOf()).toBeNull();
    expect(await aiCalls(t)).toMatchObject([{ feature: 'summary', ok: false, errorKind: 'timeout' }]);

    gemini.mockResolvedValue({ ok: true, text: 'not json' });
    await t.action(internal.ai.weekly.run, {});
    expect((await aiCalls(t)).map((c) => c.errorKind)).toEqual(['timeout', 'invalid']);

    gemini.mockClear();
    vi.stubEnv('GEMINI_API_KEY', '');
    await t.action(internal.ai.weekly.run, {});
    expect(gemini).not.toHaveBeenCalled();
    expect(await weeks(t)).toEqual(['2026-11-30']);
  });

  it('keeps one row per week, the last 12 weeks', async () => {
    const t = await setup();
    gemini.mockResolvedValue({ ok: false, kind: 'unavailable' });
    for (let week = 0; week < 14; week += 1) {
      vi.setSystemTime(MONDAY + week * 7 * 86_400_000);
      await t.action(internal.ai.weekly.run, {});
      await t.action(internal.ai.weekly.run, {}); // a second run of the same week replaces it
    }
    const kept = await weeks(t);
    expect(kept).toHaveLength(12);
    expect(kept[0]).toBe('2026-12-14');
    expect(kept[11]).toBe('2027-03-01');
  });
});

describe('weekly.latest', () => {
  it('is for real admins while the switch is on; nothing before the first week', async () => {
    const t = await setup();
    expect(readAppError(await t.query(api.weekly.latest, {}).catch((e: unknown) => e))?.code).toBe(
      'ERR_UNAUTHENTICATED',
    );
    const { as: member, userId } = await signIn(t, 'member@example.com');
    await insertProfile(t, userId, { role: 'member' });
    expect(readAppError(await member.query(api.weekly.latest, {}).catch((e: unknown) => e))?.code).toBe(
      'ERR_FORBIDDEN',
    );
    const real = await admin(t);
    expect(await real.query(api.weekly.latest, {})).toEqual({ summary: null });
    expect(await (await admin(t, true)).query(api.weekly.latest, {})).toBeNull();
    await setSetting(t, 'features', defaultSettings().features);
    expect(await real.query(api.weekly.latest, {})).toBeNull();
  });
});
