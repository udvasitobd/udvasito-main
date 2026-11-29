/**
 * `intake.parse` (specs §6.4, SCR-M02 "Fill the form for me", PRD §6.1–6.3, Q-052): rules first; the AI only when a
 * required field is still empty and the switch, S-29, the per-minute limit and the day's quota allow it; only
 * redacted text goes out; AI problems never throw; the AI log is redacted and deleted after S-36 days. The Gemini
 * call is mocked — no test talks to Google. Hospitals and people are test data only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { api, internal } from './_generated/api';
import type { Id } from './_generated/dataModel';
import { readAppError } from './_lib/errors';
import { generateJson } from './ai/gemini';
import { MASK } from './rules/redaction';
import { insertProfile, makeT, signIn, type T } from './test.setup';

vi.mock('./ai/gemini', () => ({ generateJson: vi.fn() }));
const gemini = vi.mocked(generateJson);

/** Sunday 29 Nov 2026, 10:00 in Dhaka (04:00 UTC); 28 Nov in Los Angeles. */
const NOW = Date.UTC(2026, 10, 29, 4, 0);
const DAY = 24 * 60 * 60 * 1000;
const MODEL = 'gemini-flash-lite-latest';

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  vi.stubEnv('GEMINI_API_KEY', 'test-key');
  gemini.mockReset();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

async function codeOf(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    const data = readAppError(error);
    return data ? [data.code, data.messageKey].filter(Boolean).join(' ') : String(error);
  }
  return 'no error';
}

/** The AI's reply as the schema shapes it; fields not given are null. */
const reply = (fields: Record<string, unknown> = {}) => ({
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

const setSetting = (t: T, key: string, value: unknown) =>
  t.run(async (ctx) => {
    const row = await ctx.db
      .query('settings')
      .withIndex('by_key', (q) => q.eq('key', key))
      .unique();
    if (row) await ctx.db.patch(row._id, { value });
    else await ctx.db.insert('settings', { key, value });
  });

/** The places with the codes of the bundled list (as `seed-places` loads them), two hospitals and a member. */
async function scene() {
  const t = makeT();
  const ids = await t.run(async (ctx) => {
    const base = { lat: 22.35, lng: 91.83, isMetroThana: false, neighbourIds: [] };
    const division = await ctx.db.insert('places', {
      ...base,
      level: 'division',
      code: 'BD20',
      nameEn: 'Chattogram',
      nameBn: 'চট্টগ্রাম',
    });
    const district = await ctx.db.insert('places', {
      ...base,
      level: 'district',
      code: 'BD2015',
      nameEn: 'Chattogram',
      nameBn: 'চট্টগ্রাম',
      parentId: division,
    });
    const panchlaish = await ctx.db.insert('places', {
      ...base,
      level: 'upazila',
      code: 'BD20150057',
      nameEn: 'Panchlaish',
      nameBn: 'পাঁচলাইশ',
      parentId: district,
      isMetroThana: true,
    });
    const hospital = {
      type: 'hospital' as const,
      divisionId: division,
      districtId: district,
      upazilaId: panchlaish,
      lat: 22.36,
      lng: 91.83,
      active: true,
      isDemo: false,
    };
    const cmch = await ctx.db.insert('hospitals', {
      ...hospital,
      nameEn: 'Test Medical College Hospital',
      nameBn: 'টেস্ট মেডিকেল কলেজ হাসপাতাল',
      aliases: ['TMCH'],
      searchText: 'test medical college hospital tmch',
    });
    const park = await ctx.db.insert('hospitals', {
      ...hospital,
      nameEn: 'Lakeview Hospital',
      nameBn: 'লেকভিউ হাসপাতাল',
      aliases: ['Lakeview'],
      searchText: 'lakeview hospital',
    });
    await ctx.db.insert('hospitals', {
      ...hospital,
      nameEn: 'Practice Hospital',
      nameBn: 'অনুশীলন হাসপাতাল',
      aliases: ['Lakeview'],
      searchText: 'practice hospital',
      isDemo: true,
    });
    return { division, district, panchlaish, cmch, park };
  });
  const { userId, as } = await signIn(t, 'intake@example.com');
  const profileId = await insertProfile(t, userId);
  return { t, as, profileId, ...ids };
}

type Scene = Awaited<ReturnType<typeof scene>>;
const parse = (s: Scene, text: string, more: { clientId?: string; source?: 'voice' | 'text' | 'paste' } = {}) =>
  s.as.action(api.intake.parse, {
    text,
    lang: 'en',
    source: more.source ?? 'text',
    clientId: more.clientId ?? 'draft-0001',
  });

const aiLog = (t: T) => t.run((ctx) => ctx.db.query('aiCalls').collect());
const aiEvents = (t: T) =>
  t.run(async (ctx) => (await ctx.db.query('events').collect()).filter((e) => e.name === 'ai_call'));

describe('access', () => {
  it('needs a signed-in member who finished onboarding', async () => {
    const s = await scene();
    expect(
      await codeOf(
        s.t.action(api.intake.parse, { text: 'B+ now TMCH', lang: 'en', source: 'text', clientId: 'draft-0001' }),
      ),
    ).toBe('ERR_UNAUTHENTICATED');
    const fresh = await signIn(s.t, 'intake-fresh@example.com');
    expect(
      await codeOf(
        fresh.as.action(api.intake.parse, { text: 'B+ now TMCH', lang: 'en', source: 'text', clientId: 'draft-0001' }),
      ),
    ).toBe('ERR_CONSENT_REQUIRED');
  });
});

describe('input checks', () => {
  it('VAL-13: 5–2,000 characters after trimming; a draft id is required', async () => {
    const s = await scene();
    expect(await codeOf(parse(s, '  B+  '))).toBe('ERR_VALIDATION validation.VAL-13.short');
    expect(await codeOf(parse(s, 'B+ now TMCH '.repeat(200)))).toBe('ERR_VALIDATION validation.VAL-13.long');
    expect(await codeOf(parse(s, 'B+ now TMCH', { clientId: '' }))).toMatch(/^ERR_VALIDATION/);
    expect(await codeOf(parse(s, `  ${'x'.repeat(1990)} B+ now  `))).toBe('no error');
  });

  it('10 an hour per person', async () => {
    const s = await scene();
    for (let i = 0; i < 10; i += 1) expect(await codeOf(parse(s, 'B+ now TMCH'))).toBe('no error');
    expect(await codeOf(parse(s, 'B+ now TMCH'))).toBe('ERR_RATE_LIMITED');
    vi.setSystemTime(NOW + 61 * 60 * 1000);
    expect(await codeOf(parse(s, 'B+ now TMCH'))).toBe('no error');
  });
});

describe('rules first', () => {
  it('a complete message needs no AI; the number comes back only as extractedPhone', async () => {
    const s = await scene();
    const out = await parse(s, 'B+ 2 bag TMCH kal sokal, call 01712345678');
    expect(out.fields).toEqual({
      bloodGroup: 'B+',
      units: 2,
      hospitalId: s.cmch,
      neededBy: { mode: 'pick', date: '2026-11-30', time: '09:00' },
    });
    expect(out.hospitalCandidates.map((h) => h._id)).toEqual([s.cmch]);
    expect(out.hospitalCandidates).toEqual([
      {
        _id: s.cmch,
        nameEn: 'Test Medical College Hospital',
        nameBn: 'টেস্ট মেডিকেল কলেজ হাসপাতাল',
        divisionId: s.division,
        districtId: s.district,
        upazila: { _id: s.panchlaish, nameEn: 'Panchlaish', nameBn: 'পাঁচলাইশ' },
      },
    ]);
    expect(out).toMatchObject({ missing: [], aiUsed: false, aiFields: [], extractedPhone: '+8801712345678' });
    expect(out.aiError).toBeUndefined();
    expect(gemini).not.toHaveBeenCalled();
    expect(await aiLog(s.t)).toEqual([]);
  });

  it('a thana from the bundled list comes back as place ids', async () => {
    const s = await scene();
    const out = await parse(s, 'O- ekhoni Panchlaish');
    expect(out.fields).toEqual({
      bloodGroup: 'O-',
      neededBy: { mode: 'now' },
      divisionId: s.division,
      districtId: s.district,
      upazilaId: s.panchlaish,
      placeText: 'Panchlaish',
    });
    expect(out.missing).toEqual([]);
    expect(gemini).not.toHaveBeenCalled();
  });

  it('a place code the table lacks is left out, so the form asks for it', async () => {
    const s = await scene();
    await setSetting(s.t, 'ai.features', {
      intake: false,
      duplicate: true,
      assistant: true,
      appeal: true,
      summary: true,
    });
    const out = await parse(s, 'O- ekhoni Double Mooring');
    expect(out.fields).toMatchObject({ districtId: s.district, placeText: 'Double Mooring' });
    expect(out.fields.upazilaId).toBeUndefined();
    expect(out.missing).toEqual(['place']);
  });

  it("only the caller's own area: practice hospitals never match real requests", async () => {
    const s = await scene();
    const out = await parse(s, 'B+ now Lakeview');
    expect(out.fields.hospitalId).toBe(s.park);
    expect(out.hospitalCandidates.map((h) => h._id)).toEqual([s.park]);
  });
});

describe('when the AI is not used', () => {
  it('switched off (ai.features.intake): the rules\' fields and aiError "disabled"', async () => {
    const s = await scene();
    await setSetting(s.t, 'ai.features', {
      intake: false,
      duplicate: true,
      assistant: true,
      appeal: true,
      summary: true,
    });
    const out = await parse(s, 'need blood at TMCH please');
    expect(out).toMatchObject({
      fields: { hospitalId: s.cmch },
      missing: ['bloodGroup', 'neededBy'],
      aiError: 'disabled',
    });
    expect(gemini).not.toHaveBeenCalled();
  });

  it('no API key: aiError "unavailable", nothing reserved', async () => {
    const s = await scene();
    vi.stubEnv('GEMINI_API_KEY', '');
    const out = await parse(s, 'need blood at TMCH please');
    expect(out.aiError).toBe('unavailable');
    expect(gemini).not.toHaveBeenCalled();
    expect(await s.t.run((ctx) => ctx.db.query('aiQuota').collect())).toEqual([]);
  });
});

describe('the AI fills what is missing', () => {
  const MESSAGE = 'Patient: Karim Uddin, rokto lagbe TMCH e, call 01812345678';

  it('only empty fields, marked; only redacted text goes out; the log keeps no number or name', async () => {
    const s = await scene();
    gemini.mockResolvedValue(
      reply({ bloodGroup: 'O+', hospitalName: 'Lakeview Hospital', neededBy: { kind: 'now', isoDateTime: null } }),
    );
    const out = await parse(s, MESSAGE, { source: 'paste' });
    expect(out.fields).toEqual({ bloodGroup: 'O+', hospitalId: s.cmch, neededBy: { mode: 'now' } });
    expect(out).toMatchObject({
      aiFields: ['bloodGroup', 'neededBy'],
      aiUsed: true,
      missing: [],
      extractedPhone: '+8801812345678',
    });
    expect(out.aiError).toBeUndefined();

    expect(gemini).toHaveBeenCalledTimes(1);
    const [apiKey, model, payload, timeoutMs] = gemini.mock.calls[0]!;
    expect([apiKey, model, timeoutMs]).toEqual(['test-key', MODEL, 8000]);
    expect(payload.systemInstruction).toContain("Today's date in Asia/Dhaka is 2026-11-29.");
    const sent = JSON.stringify(payload);
    for (const secret of ['Karim', 'Uddin', '1812345678']) expect(sent).not.toContain(secret);
    expect(payload.contents).toContain(MASK.phone);
    expect(payload.contents).toContain(MASK.name);

    const [row] = await aiLog(s.t);
    expect(row).toMatchObject({ feature: 'intake', model: MODEL, ok: true, profileId: s.profileId, isDemo: false });
    for (const secret of ['Karim', 'Uddin', '1812345678']) expect(JSON.stringify(row)).not.toContain(secret);
    const [event] = await aiEvents(s.t);
    expect(event?.props).toMatchObject({ feature: 'intake', model: MODEL, ok: true, filled: 2, source: 'paste' });
    expect(JSON.stringify(event)).not.toMatch(/1812345678|Karim/);
    expect(await s.t.run((ctx) => ctx.db.query('aiQuota').collect())).toMatchObject([
      { day: '2026-11-28', model: MODEL, count: 1 },
    ]);
  });

  it('a reply that repeats a number is logged redacted', async () => {
    const s = await scene();
    gemini.mockResolvedValue({ ok: true, text: '{"bloodGroup": "B+", "hospitalName": "call 01812345678"}' });
    await parse(s, MESSAGE);
    const [row] = await aiLog(s.t);
    expect(row?.output).not.toContain('1812345678');
  });

  it('S-29: two AI calls per person and draft, then aiError "quota" (a new draft starts again)', async () => {
    const s = await scene();
    gemini.mockResolvedValue(reply());
    // The AI answered but found nothing: no error, nothing filled.
    expect(await parse(s, MESSAGE)).toMatchObject({ aiUsed: false, aiFields: [], missing: ['bloodGroup', 'neededBy'] });
    expect((await parse(s, MESSAGE)).aiError).toBeUndefined();
    expect(gemini).toHaveBeenCalledTimes(2);
    expect(await parse(s, MESSAGE)).toMatchObject({ aiError: 'quota', fields: { hospitalId: s.cmch } });
    expect(gemini).toHaveBeenCalledTimes(2);
    gemini.mockResolvedValue(reply({ bloodGroup: 'A+' }));
    expect((await parse(s, MESSAGE, { clientId: 'draft-0002' })).fields.bloodGroup).toBe('A+');
    await setSetting(s.t, 'aiIntakeCallsPerRequest', 0);
    expect((await parse(s, MESSAGE, { clientId: 'draft-0003' })).aiError).toBe('quota');
    expect(gemini).toHaveBeenCalledTimes(3);
  });

  it('the day\'s quota (ai.limits.liteDaily) is used up: aiError "quota" until midnight in Los Angeles', async () => {
    const s = await scene();
    await setSetting(s.t, 'ai.limits', { liteDaily: 1, liteRpm: 15, flashDaily: 20 });
    gemini.mockResolvedValue(reply({ bloodGroup: 'A+' }));
    expect((await parse(s, MESSAGE, { clientId: 'draft-0001' })).aiUsed).toBe(true);
    expect((await parse(s, MESSAGE, { clientId: 'draft-0002' })).aiError).toBe('quota');
    vi.setSystemTime(Date.UTC(2026, 10, 29, 8, 0)); // 00:00 in Los Angeles
    expect((await parse(s, MESSAGE, { clientId: 'draft-0003' })).aiUsed).toBe(true);
    expect(gemini).toHaveBeenCalledTimes(2);
  });

  it('the per-minute limit (ai.limits.liteRpm)', async () => {
    const s = await scene();
    await setSetting(s.t, 'ai.limits', { liteDaily: 500, liteRpm: 1, flashDaily: 20 });
    gemini.mockResolvedValue(reply({ bloodGroup: 'A+' }));
    expect((await parse(s, MESSAGE, { clientId: 'draft-0001' })).aiUsed).toBe(true);
    expect((await parse(s, MESSAGE, { clientId: 'draft-0002' })).aiError).toBe('quota');
    vi.setSystemTime(NOW + 61 * 1000);
    expect((await parse(s, MESSAGE, { clientId: 'draft-0003' })).aiUsed).toBe(true);
  });

  it.each([
    ['a timeout', { ok: false as const, kind: 'timeout' as const }, 'unavailable', 'timeout'],
    ['Google down', { ok: false as const, kind: 'unavailable' as const }, 'unavailable', 'unavailable'],
    ["Google's own quota", { ok: false as const, kind: 'quota' as const }, 'quota', 'quota'],
    ['a reply that is not JSON', { ok: true as const, text: 'Sorry, I cannot help' }, 'unavailable', 'invalid'],
  ])("%s: the rules' fields, an aiError, a failed log row", async (_name, result, aiError, errorKind) => {
    const s = await scene();
    gemini.mockResolvedValue(result);
    const out = await parse(s, MESSAGE);
    expect(out).toMatchObject({
      aiError,
      aiUsed: false,
      fields: { hospitalId: s.cmch },
      extractedPhone: '+8801812345678',
    });
    expect(await aiLog(s.t)).toMatchObject([{ ok: false, errorKind }]);
    expect((await aiEvents(s.t))[0]?.props).toMatchObject({ ok: false, errorKind });
  });

  it('a thrown error never reaches the person', async () => {
    const s = await scene();
    gemini.mockRejectedValue(new Error('boom'));
    expect(await parse(s, MESSAGE)).toMatchObject({ aiError: 'unavailable', fields: { hospitalId: s.cmch } });
  });

  it('an AI place is matched to the lists and returned as ids', async () => {
    const s = await scene();
    gemini.mockResolvedValue(
      reply({ hospitalName: 'Delta Hospital', area: 'Panchlaish', neededBy: { kind: 'today', isoDateTime: null } }),
    );
    const out = await parse(s, 'B+ rokto lagbe, patient Karim');
    expect(out.fields).toEqual({
      bloodGroup: 'B+',
      neededBy: { mode: 'today' },
      divisionId: s.division,
      districtId: s.district,
      upazilaId: s.panchlaish,
      placeText: 'Delta Hospital',
    });
    expect(out.aiFields).toEqual(['neededBy', 'divisionId', 'districtId', 'upazilaId', 'placeText']);
  });
});

describe('retention (S-36)', () => {
  it('the daily job deletes AI log rows older than aiLogRetentionDays, in batches', async () => {
    const s = await scene();
    const row = {
      feature: 'intake' as const,
      model: MODEL,
      ok: true,
      inputRedacted: 'B+ [phone]',
      output: '{}',
      latencyMs: 10,
      isDemo: false,
    };
    await s.t.run(async (ctx) => {
      for (let i = 0; i < 205; i += 1) await ctx.db.insert('aiCalls', row);
    });
    vi.setSystemTime(NOW + 29 * DAY);
    const kept: Id<'aiCalls'> = await s.t.run((ctx) => ctx.db.insert('aiCalls', row));
    vi.setSystemTime(NOW + 30 * DAY + 60 * 1000);
    await s.t.mutation(internal.retention.daily, {});
    await s.t.finishAllScheduledFunctions(vi.runAllTimers);
    expect((await aiLog(s.t)).map((r) => r._id)).toEqual([kept]);
  });
});
