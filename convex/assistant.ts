/**
 * "Can I donate?" assistant (SCR-M08, F-604, US-D10, Q-101; switch `assistant`) — specs §6.4.
 *
 * `faqList`: the approved FAQ in one language, for the screen's suggestions and its own search. `ask`: one question →
 * an approved answer word for word, or which fixed reply to show. AI only picks the entry; before it, an FAQ question
 * typed as written and a question that names an illness are answered without a call. What reaches the AI is the
 * redacted question and the approved FAQ (CLAUDE.md rule 4).
 *
 * AI problems never throw (specs §6.7): `search` tells the screen to search the FAQ itself — the AI switch off, the
 * day's AI use past the PRD §6.3 cut-off, or no usable reply. S-29 counts only questions that reach the AI, per person
 * and Dhaka day. FAQ entries are shared content, so practice accounts use the assistant too; their log rows are
 * practice rows.
 */
import { DAY, HOUR } from '@convex-dev/rate-limiter';
import { v } from 'convex/values';

import { internal } from './_generated/api';
import type { Id } from './_generated/dataModel';
import { internalMutation, internalQuery, type QueryCtx } from './_generated/server';
import { memberAction, publicQuery } from './_lib/auth';
import { appError, validationError } from './_lib/errors';
import { logEvent } from './_lib/events';
import { rateLimitedError, rateLimiter } from './_lib/rateLimits';
import { getSettings } from './_lib/settings';
import { reserveLowPriorityAi } from './_lib/usage';
import { checkQuestion, faqForAi, faqItem, readPick, readQuestion, sameQuestion, type Lang } from './rules/assistant';
import { redact } from './rules/redaction';

/** The FAQ is a few dozen entries (DEP-03: ≥ 30). */
const FAQ_MAX = 200;
/** The AI log keeps this much of each text (as intake). */
const LOG_TEXT_MAX = 2000;
/** Dhaka midnight (UTC+6), so "today's limit" starts anew with the day. */
const DHAKA_MIDNIGHT = 18 * HOUR;

const langArg = v.union(v.literal('en'), v.literal('bn'));

/** The approved entries in the reader's language, in the order of SCR-A12's list (newest first). */
async function approvedFaq(ctx: QueryCtx, lang: Lang) {
  const rows = await ctx.db
    .query('faqEntries')
    .withIndex('by_status', (q) => q.eq('status', 'approved'))
    .order('desc')
    .take(FAQ_MAX);
  return rows.map((row) => faqItem(row, lang));
}

/** The approved FAQ, or null while the switch is off. */
export const faqList = publicQuery({
  args: { lang: langArg },
  handler: async (ctx, { lang }) => {
    if (!(await getSettings(ctx)).features.assistant) return null;
    return await approvedFaq(ctx, lang);
  },
});

export type AssistantReply =
  /** `byAi`: AI picked this entry, so the screen labels it (PRD §6.4 rule 2). */
  | { mode: 'faq'; faqId: Id<'faqEntries'>; question: string; answer: string; byAi: boolean }
  | { mode: 'doctor' }
  | { mode: 'nomatch' }
  | { mode: 'limit'; perDay: number }
  | { mode: 'search' };

/** The FAQ, whether AI may be asked at all, and the model; null while the switch is off. */
export const context = internalQuery({
  args: { lang: langArg },
  handler: async (ctx, { lang }) => {
    const settings = await getSettings(ctx);
    if (!settings.features.assistant) return null;
    return {
      entries: await approvedFaq(ctx, lang),
      ai: settings['ai.features'].assistant,
      model: settings['ai.models'].lite,
    };
  },
});

/** One AI question for this person, if S-29 and the day's AI use allow it. A refusal costs nothing. */
export const reserve = internalMutation({
  args: { profileId: v.id('profiles'), model: v.string() },
  handler: async (ctx, { profileId, model }): Promise<'ok' | 'search' | { perDay: number }> => {
    const settings = await getSettings(ctx);
    const perDay = settings.assistantQuestionsPerDay;
    // 0 = no AI questions at all: the assistant is a FAQ search.
    if (perDay < 1) return 'search';
    const mine = {
      key: profileId,
      config: { kind: 'fixed window', rate: perDay, period: DAY, start: DHAKA_MIDNIGHT },
    } as const;
    if (!(await rateLimiter.check(ctx, 'assistantPerDay', mine)).ok) return { perDay };
    if (!(await reserveLowPriorityAi(ctx, settings, model))) return 'search';
    await rateLimiter.limit(ctx, 'assistantPerDay', mine);
    return 'ok';
  },
});

/** The AI log row (redacted question; kept S-36 days) and the `ai_call` event (enums and numbers only). */
export const record = internalMutation({
  args: {
    profileId: v.id('profiles'),
    isDemo: v.boolean(),
    model: v.string(),
    ok: v.boolean(),
    errorKind: v.optional(v.string()),
    questionRedacted: v.string(),
    output: v.string(),
    latencyMs: v.number(),
    mode: v.optional(v.union(v.literal('faq'), v.literal('doctor'), v.literal('nomatch'))),
  },
  handler: async (ctx, args): Promise<null> => {
    const { model, ok, errorKind, latencyMs, isDemo } = args;
    await ctx.db.insert('aiCalls', {
      feature: 'assistant',
      model,
      ok,
      ...(errorKind !== undefined ? { errorKind } : {}),
      inputRedacted: args.questionRedacted.slice(0, LOG_TEXT_MAX),
      output: args.output.slice(0, LOG_TEXT_MAX),
      latencyMs,
      profileId: args.profileId,
      isDemo,
    });
    await logEvent(ctx, {
      name: 'ai_call',
      isDemo,
      actorRole: 'member',
      props: {
        feature: 'assistant',
        model,
        ok,
        errorKind: errorKind ?? null,
        latencyMs,
        mode: args.mode ?? null,
      },
    });
    return null;
  },
});

export const ask = memberAction({
  args: { question: v.string(), lang: langArg },
  handler: async (ctx, { question, lang }): Promise<AssistantReply> => {
    const checked = checkQuestion(question);
    if (!checked.ok) throw validationError(checked.error);
    const { profile, isDemo } = ctx.caller;
    const limit = await rateLimiter.limit(ctx, 'assistantPerHour', { key: profile._id });
    if (!limit.ok) throw rateLimitedError(limit.retryAfter);
    const faq = await ctx.runQuery(internal.assistant.context, { lang });
    if (!faq) throw appError('ERR_NOT_FOUND');

    const { entries, model } = faq;
    const answer = (entry: (typeof entries)[number], byAi: boolean): AssistantReply => ({
      mode: 'faq',
      faqId: entry._id,
      question: entry.question,
      answer: entry.answer,
      byAi,
    });
    const same = sameQuestion(checked.value, entries);
    if (same) return answer(same, false);
    const { redacted, namesIllness } = readQuestion(checked.value);
    if (namesIllness) return { mode: 'doctor' };
    if (!faq.ai || !process.env.GEMINI_API_KEY || entries.length === 0) return { mode: 'search' };

    try {
      const reserved = await ctx.runMutation(internal.assistant.reserve, { profileId: profile._id, model });
      if (reserved === 'search') return { mode: 'search' };
      if (reserved !== 'ok') return { mode: 'limit', perDay: reserved.perDay };
      const started = Date.now();
      const reply = await ctx.runAction(internal.ai.assistant.pick, {
        model,
        faq: faqForAi(entries),
        questionRedacted: redacted,
      });
      const pick = reply.ok ? readPick(reply.text, entries.length) : null;
      try {
        await ctx.runMutation(internal.assistant.record, {
          profileId: profile._id,
          isDemo,
          model,
          ok: pick !== null,
          ...(pick ? { mode: pick.mode } : { errorKind: reply.ok ? 'invalid' : reply.kind }),
          questionRedacted: redacted,
          output: reply.ok ? redact(reply.text).text : '',
          latencyMs: Date.now() - started,
        });
      } catch {
        // A missing log row must not take the person's answer away.
      }
      if (!pick) return { mode: 'search' };
      const entry = pick.mode === 'faq' ? entries[pick.index] : undefined;
      if (entry) return answer(entry, true);
      return pick.mode === 'doctor' ? { mode: 'doctor' } : { mode: 'nomatch' };
    } catch {
      return { mode: 'search' };
    }
  },
});
