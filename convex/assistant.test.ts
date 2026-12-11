/**
 * The "Can I donate?" assistant (SCR-M08, F-604, US-D10, Q-101; specs §6.4 `assistant.*`; switch `assistant`): only
 * approved entries, word for word; an illness never reaches the AI; only redacted text goes out; S-29 a day; under
 * the PRD §6.3 cut-off only; AI problems become "search the FAQ", never an error. The Gemini call is mocked — no test
 * talks to Google.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { api } from './_generated/api';
import { readAppError } from './_lib/errors';
import { generateJson } from './ai/gemini';
import { defaultSettings, type SettingKey } from './rules/settings';
import { insertProfile, makeT, signIn, type T } from './test.setup';

vi.mock('./ai/gemini', () => ({ generateJson: vi.fn() }));
const gemini = vi.mocked(generateJson);

/** Friday 11 Dec 2026, 22:00 in Dhaka (16:00 UTC); 11 Dec in Los Angeles. */
const NOW = Date.UTC(2026, 11, 11, 16, 0);
const HOUR = 60 * 60 * 1000;
const MODEL = defaultSettings()['ai.models'].lite;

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

const codeOf = async (promise: Promise<unknown>) => {
  try {
    await promise;
  } catch (error) {
    const data = readAppError(error);
    return data ? [data.code, data.messageKey].filter(Boolean).join(' ') : String(error);
  }
  return 'no error';
};

const setSetting = (t: T, key: SettingKey, value: unknown) =>
  t.run(async (ctx) => {
    const row = await ctx.db
      .query('settings')
      .withIndex('by_key', (q) => q.eq('key', key))
      .unique();
    if (row) await ctx.db.patch(row._id, { value });
    else await ctx.db.insert('settings', { key, value });
  });

const WHO = {
  questionEn: 'Who can give blood?',
  questionBn: 'কারা রক্ত দিতে পারেন?',
  answerEn: 'Healthy adults.',
  answerBn: 'সুস্থ প্রাপ্তবয়স্করা।',
  tags: ['eligibility'],
};
const TATTOO = {
  questionEn: 'Can I give blood after a tattoo?',
  questionBn: 'ট্যাটুর পর কি রক্ত দেওয়া যায়?',
  answerEn: 'After some months. The blood bank decides.',
  answerBn: 'কয়েক মাস পরে। ব্লাড ব্যাংক সিদ্ধান্ত নেয়।',
  tags: ['tattoo'],
};
const DRAFT = { ...WHO, questionEn: 'Draft question nobody approved?', questionBn: 'খসড়া প্রশ্ন?' };

async function scene({ on = true, isDemo = false } = {}) {
  const t = makeT();
  await setSetting(t, 'features', { ...defaultSettings().features, assistant: on });
  await setSetting(t, 'ai.features', { ...defaultSettings()['ai.features'], assistant: true });
  const ids = await t.run(async (ctx) => ({
    // Newest first, as SCR-A12 lists them: 1 = who, 2 = tattoo.
    tattoo: await ctx.db.insert('faqEntries', { ...TATTOO, status: 'approved' }),
    draft: await ctx.db.insert('faqEntries', { ...DRAFT, status: 'draft' }),
    who: await ctx.db.insert('faqEntries', { ...WHO, status: 'approved' }),
  }));
  const { as, userId } = await signIn(t, 'assistant@example.com');
  const profileId = await insertProfile(t, userId, { isDemo });
  const ask = (question: string, lang: 'en' | 'bn' = 'en') => as.action(api.assistant.ask, { question, lang });
  return { t, as, profileId, ask, ...ids };
}

const picks = (pick: unknown) => gemini.mockResolvedValue({ ok: true, text: JSON.stringify(pick) });
const aiLog = (t: T) => t.run((ctx) => ctx.db.query('aiCalls').collect());
const events = (t: T) =>
  t.run(async (ctx) => (await ctx.db.query('events').collect()).filter((e) => e.name === 'ai_call'));
const quota = (t: T) => t.run(async (ctx) => (await ctx.db.query('aiQuota').collect()).map((q) => q.count));

describe('assistant.faqList', () => {
  it('anyone gets the approved entries in one language; null while the switch is off', async () => {
    const s = await scene();
    const en = await s.t.query(api.assistant.faqList, { lang: 'en' });
    expect(en).toEqual([
      { _id: s.who, question: WHO.questionEn, answer: WHO.answerEn, otherQuestion: WHO.questionBn, tags: WHO.tags },
      {
        _id: s.tattoo,
        question: TATTOO.questionEn,
        answer: TATTOO.answerEn,
        otherQuestion: TATTOO.questionBn,
        tags: TATTOO.tags,
      },
    ]);
    const bn = await s.t.query(api.assistant.faqList, { lang: 'bn' });
    expect(bn?.map((e) => e.question)).toEqual([WHO.questionBn, TATTOO.questionBn]);

    const off = await scene({ on: false });
    expect(await off.t.query(api.assistant.faqList, { lang: 'en' })).toBeNull();
  });
});

describe('assistant.ask: who and what', () => {
  it('needs a member who finished onboarding, and the switch', async () => {
    const s = await scene();
    const question = { question: WHO.questionEn, lang: 'en' as const };
    expect(await codeOf(s.t.action(api.assistant.ask, question))).toBe('ERR_UNAUTHENTICATED');
    const fresh = await signIn(s.t, 'assistant-fresh@example.com');
    expect(await codeOf(fresh.as.action(api.assistant.ask, question))).toBe('ERR_CONSENT_REQUIRED');
    const off = await scene({ on: false });
    expect(await codeOf(off.ask(WHO.questionEn))).toBe('ERR_NOT_FOUND');
  });

  it('VAL-21: 3–300 characters', async () => {
    const s = await scene();
    expect(await codeOf(s.ask(' a '))).toBe('ERR_VALIDATION validation.VAL-21.invalid');
    expect(await codeOf(s.ask('x'.repeat(301)))).toBe('ERR_VALIDATION validation.VAL-21.invalid');
  });

  it('60 an hour per person, whatever the answer', async () => {
    const s = await scene();
    for (let i = 0; i < 60; i += 1) expect(await codeOf(s.ask(WHO.questionEn))).toBe('no error');
    expect(await codeOf(s.ask(WHO.questionEn))).toBe('ERR_RATE_LIMITED');
    vi.setSystemTime(NOW + HOUR + 1000);
    expect(await codeOf(s.ask(WHO.questionEn))).toBe('no error');
  });
});

describe('assistant.ask: without a call', () => {
  it('an FAQ question as written gets its approved answer', async () => {
    const s = await scene();
    expect(await s.ask('can i give blood after a TATTOO')).toEqual({
      mode: 'faq',
      faqId: s.tattoo,
      question: TATTOO.questionEn,
      answer: TATTOO.answerEn,
      byAi: false,
    });
    expect(await s.ask(TATTOO.questionEn, 'bn')).toMatchObject({ mode: 'faq', answer: TATTOO.answerBn });
    expect(gemini).not.toHaveBeenCalled();
    expect(await quota(s.t)).toEqual([]);
  });

  it('a question that names an illness gets the fixed reply and never reaches the AI or the log', async () => {
    const s = await scene();
    expect(await s.ask('I have hepatitis B. Can I donate?')).toEqual({ mode: 'doctor' });
    expect(await s.ask('আমার থ্যালাসেমিয়া আছে, রক্ত দিতে পারব?', 'bn')).toEqual({ mode: 'doctor' });
    expect(gemini).not.toHaveBeenCalled();
    expect(await aiLog(s.t)).toEqual([]);
  });

  it('the AI switch off, no key, or an empty FAQ: the screen searches the FAQ itself', async () => {
    const s = await scene();
    const question = 'how long after ink on my arm';
    // As it ships (Q-101): the AI half waits for the privacy notice that names it.
    await setSetting(s.t, 'ai.features', defaultSettings()['ai.features']);
    expect(await s.ask(question)).toEqual({ mode: 'search' });
    await setSetting(s.t, 'ai.features', { ...defaultSettings()['ai.features'], assistant: true });
    vi.stubEnv('GEMINI_API_KEY', '');
    expect(await s.ask(question)).toEqual({ mode: 'search' });
    vi.stubEnv('GEMINI_API_KEY', 'test-key');
    await s.t.run(async (ctx) => {
      for (const id of [s.who, s.tattoo]) await ctx.db.delete(id);
    });
    expect(await s.ask(question)).toEqual({ mode: 'search' });
    expect(gemini).not.toHaveBeenCalled();
  });
});

describe('assistant.ask: the AI picks', () => {
  it('the approved answer word for word; only the redacted question and the approved FAQ go out', async () => {
    const s = await scene();
    picks({ mode: 'faq', entry: 2, answer: 'Yes, go right now!' });
    const reply = await s.ask('My name is Rahim Uddin, 01712345678. I got ink on my arm, may I donate?');
    expect(reply).toEqual({
      mode: 'faq',
      faqId: s.tattoo,
      question: TATTOO.questionEn,
      answer: TATTOO.answerEn,
      byAi: true,
    });

    expect(gemini).toHaveBeenCalledTimes(1);
    const [key, model, payload] = gemini.mock.calls[0]!;
    expect([key, model]).toEqual(['test-key', MODEL]);
    const sent = JSON.stringify(payload);
    expect(sent).not.toMatch(/Rahim|0171|Draft question/);
    expect(payload.contents).toContain(`1. ${WHO.questionEn}\n${WHO.answerEn}\n\n2. ${TATTOO.questionEn}`);
    expect(payload.contents).toContain('[phone]');

    const [row, ...more] = await aiLog(s.t);
    expect(more).toEqual([]);
    expect(row).toMatchObject({ feature: 'assistant', model: MODEL, ok: true, profileId: s.profileId, isDemo: false });
    expect(row?.inputRedacted).not.toMatch(/Rahim|0171/);
    expect((await events(s.t)).map((e) => e.props)).toEqual([
      { feature: 'assistant', model: MODEL, ok: true, errorKind: null, latencyMs: 0, mode: 'faq' },
    ]);
    expect(await quota(s.t)).toEqual([1]);
  });

  it('"doctor" and "nomatch" become the fixed replies', async () => {
    const s = await scene();
    picks({ mode: 'doctor', entry: null });
    expect(await s.ask('I feel dizzy today, should I donate?')).toEqual({ mode: 'doctor' });
    picks({ mode: 'nomatch', entry: null });
    expect(await s.ask('Who won the match last night?')).toEqual({ mode: 'nomatch' });
  });

  it('an entry that does not exist, broken JSON, a failure or a crash: "search", never an error', async () => {
    const s = await scene();
    const question = 'how long after ink on my arm';
    picks({ mode: 'faq', entry: 3 });
    expect(await s.ask(question)).toEqual({ mode: 'search' });
    gemini.mockResolvedValue({ ok: true, text: 'not json' });
    expect(await s.ask(question)).toEqual({ mode: 'search' });
    gemini.mockResolvedValue({ ok: false, kind: 'timeout' });
    expect(await s.ask(question)).toEqual({ mode: 'search' });
    gemini.mockRejectedValue(new Error('boom'));
    expect(await s.ask(question)).toEqual({ mode: 'search' });
    expect((await aiLog(s.t)).map((r) => [r.ok, r.errorKind])).toEqual([
      [false, 'invalid'],
      [false, 'invalid'],
      [false, 'timeout'],
    ]);
  });

  it('a practice account uses it too; its log rows are practice rows', async () => {
    const s = await scene({ isDemo: true });
    await setSetting(s.t, 'demoAreaEnabled', true);
    picks({ mode: 'faq', entry: 1 });
    expect(await s.ask('tell me the rules for donors')).toMatchObject({ mode: 'faq', faqId: s.who });
    expect((await aiLog(s.t)).map((r) => r.isDemo)).toEqual([true]);
  });
});

describe('assistant.ask: limits', () => {
  it('S-29 AI questions a day per person; FAQ questions stay free; a new Dhaka day starts again', async () => {
    const s = await scene();
    await setSetting(s.t, 'assistantQuestionsPerDay', 2);
    picks({ mode: 'nomatch', entry: null });
    expect(await s.ask('first odd question')).toEqual({ mode: 'nomatch' });
    expect(await s.ask('second odd question')).toEqual({ mode: 'nomatch' });
    expect(await s.ask('third odd question')).toEqual({ mode: 'limit', perDay: 2 });
    expect(await s.ask(WHO.questionEn)).toMatchObject({ mode: 'faq' });
    expect(gemini).toHaveBeenCalledTimes(2);
    // 22:00 → 00:01 in Dhaka.
    vi.setSystemTime(NOW + 2 * HOUR + 60 * 1000);
    expect(await s.ask('fourth odd question')).toEqual({ mode: 'nomatch' });
  });

  it('S-29 = 0: no AI questions, the assistant is a search', async () => {
    const s = await scene();
    await setSetting(s.t, 'assistantQuestionsPerDay', 0);
    expect(await s.ask('an odd question')).toEqual({ mode: 'search' });
    expect(gemini).not.toHaveBeenCalled();
  });

  it('from the PRD §6.3 cut-off it searches instead, and the refused question is not counted', async () => {
    const s = await scene();
    await setSetting(s.t, 'assistantQuestionsPerDay', 1);
    const { liteDaily } = defaultSettings()['ai.limits'];
    await s.t.run((ctx) =>
      ctx.db.insert('aiQuota', { day: '2026-12-11', model: MODEL, count: Math.ceil(liteDaily * 0.8) }),
    );
    expect(await s.ask('an odd question')).toEqual({ mode: 'search' });
    await s.t.run(async (ctx) => {
      for (const row of await ctx.db.query('aiQuota').collect()) await ctx.db.delete(row._id);
    });
    picks({ mode: 'nomatch', entry: null });
    expect(await s.ask('an odd question')).toEqual({ mode: 'nomatch' });
    expect(await s.ask('an odd question')).toEqual({ mode: 'limit', perDay: 1 });
  });
});
