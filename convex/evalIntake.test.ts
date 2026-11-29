/**
 * `ai/evalIntake.run` (roadmap §3 P4, §5.6 DEP-09): the evaluation does what `intake.parse` does — rules first, the AI
 * only for messages with a required field still empty, redacted text only — and writes nothing. The Gemini call is
 * mocked — no test talks to Google; the hospital and the messages are invented test data.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { internal } from './_generated/api';
import { generateJson } from './ai/gemini';
import { MASK } from './rules/redaction';
import { makeT, type T } from './test.setup';

vi.mock('./ai/gemini', () => ({ generateJson: vi.fn() }));
const gemini = vi.mocked(generateJson);

/** Wednesday 2 Dec 2026, 08:00 in Dhaka. */
const NOW = Date.UTC(2026, 11, 2, 2, 0);
const HOSPITAL = 'Test Medical College Hospital';

beforeEach(() => {
  vi.stubEnv('GEMINI_API_KEY', 'test-key');
  gemini.mockReset();
});
afterEach(() => vi.unstubAllEnvs());

const reply = (fields: Record<string, unknown>) => ({
  ok: true as const,
  text: JSON.stringify({
    bloodGroup: null,
    component: null,
    isDengue: null,
    units: null,
    hospitalName: null,
    area: null,
    neededBy: { kind: null, isoDateTime: null },
    ...fields,
  }),
});

async function scene(): Promise<T> {
  const t = makeT();
  await t.run(async (ctx) => {
    // Fast calls in tests: the gap between AI calls is a minute divided by this.
    await ctx.db.insert('settings', { key: 'ai.limits', value: { liteDaily: 500, liteRpm: 60_000, flashDaily: 20 } });
    const base = { lat: 22.35, lng: 91.83, isMetroThana: false, neighbourIds: [] };
    const divisionId = await ctx.db.insert('places', {
      ...base,
      level: 'division',
      code: 'BD20',
      nameEn: 'Chattogram',
      nameBn: 'চট্টগ্রাম',
    });
    const districtId = await ctx.db.insert('places', {
      ...base,
      level: 'district',
      code: 'BD2015',
      nameEn: 'Chattogram',
      nameBn: 'চট্টগ্রাম',
      parentId: divisionId,
    });
    const upazilaId = await ctx.db.insert('places', {
      ...base,
      level: 'upazila',
      code: 'BD20150057',
      nameEn: 'Panchlaish',
      nameBn: 'পাঁচলাইশ',
      parentId: districtId,
      isMetroThana: true,
    });
    const hospital = {
      type: 'hospital' as const,
      divisionId,
      districtId,
      upazilaId,
      lat: 22.36,
      lng: 91.83,
      active: true,
    };
    await ctx.db.insert('hospitals', {
      ...hospital,
      nameEn: HOSPITAL,
      nameBn: 'টেস্ট মেডিকেল কলেজ হাসপাতাল',
      aliases: ['TMCH'],
      searchText: 'test medical college hospital tmch',
      isDemo: false,
    });
    await ctx.db.insert('hospitals', {
      ...hospital,
      nameEn: 'Practice Hospital',
      nameBn: 'অনুশীলন হাসপাতাল',
      aliases: ['Lakeview'],
      searchText: 'practice hospital',
      isDemo: true,
    });
  });
  return t;
}

const COMPLETE = { id: 'en-01', text: 'Need 2 bags B+ blood at TMCH tomorrow morning' };
const MISSING = { id: 'en-02', text: 'Patient: Karim Uddin, rokto lagbe TMCH e, call 01812345678' };

const run = (t: T, items: { id: string; text: string }[]) => t.action(internal.ai.evalIntake.run, { items, now: NOW });

describe('ai/evalIntake.run', () => {
  it('asks the AI only when a required field is missing, sends redacted text only, and writes nothing', async () => {
    const t = await scene();
    gemini.mockResolvedValue(reply({ bloodGroup: 'O+', neededBy: { kind: 'now', isoDateTime: null } }));
    const out = await run(t, [COMPLETE, MISSING]);

    expect(out.hospitals).toBe(1);
    const [complete, missing] = out.results;
    expect(complete).toMatchObject({ id: 'en-01', aiCalled: false });
    expect(complete?.ai).toEqual(complete?.rules);
    expect(complete?.rules).toMatchObject({ bloodGroup: 'B+', units: 2, hospital: HOSPITAL });

    expect(missing).toMatchObject({ id: 'en-02', aiCalled: true, rules: { hospital: HOSPITAL } });
    expect(missing?.rules.bloodGroup).toBeUndefined();
    expect(missing?.ai).toEqual({ hospital: HOSPITAL, bloodGroup: 'O+', neededBy: { mode: 'now' } });
    expect(missing?.aiError).toBeUndefined();

    expect(gemini).toHaveBeenCalledTimes(1);
    const [, , payload, timeoutMs] = gemini.mock.calls[0]!;
    expect(timeoutMs).toBe(8000);
    expect(payload.systemInstruction).toContain("Today's date in Asia/Dhaka is 2026-12-02.");
    const sent = JSON.stringify(payload);
    for (const secret of ['Karim', 'Uddin', '1812345678']) expect(sent).not.toContain(secret);
    expect(payload.contents).toContain(MASK.phone);
    // The results never carry the contact number.
    expect(JSON.stringify(out)).not.toContain('1812345678');

    const written = await t.run(async (ctx) => ({
      aiCalls: await ctx.db.query('aiCalls').collect(),
      aiQuota: await ctx.db.query('aiQuota').collect(),
      events: await ctx.db.query('events').collect(),
    }));
    expect(written).toEqual({ aiCalls: [], aiQuota: [], events: [] });
  });

  it('an AI that fails or gives no usable answer leaves the rules result in place', async () => {
    const t = await scene();
    gemini.mockResolvedValueOnce({ ok: false, kind: 'quota' }).mockResolvedValueOnce({ ok: true, text: 'not json' });
    const out = await run(t, [MISSING, { ...MISSING, id: 'en-03' }]);
    expect(out.results.map((result) => [result.aiCalled, result.aiError])).toEqual([
      [true, 'quota'],
      [true, 'invalid'],
    ]);
    for (const result of out.results) expect(result.ai).toEqual(result.rules);
  });

  it('with no key on the deployment, it says so and calls nothing', async () => {
    const t = await scene();
    vi.stubEnv('GEMINI_API_KEY', '');
    const out = await run(t, [COMPLETE, MISSING]);
    expect(out.results.map((result) => [result.aiCalled, result.aiError])).toEqual([
      [false, undefined],
      [false, 'unavailable'],
    ]);
    expect(gemini).not.toHaveBeenCalled();
  });
});
