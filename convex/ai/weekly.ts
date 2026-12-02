'use node';
/**
 * Weekly summary (F-908, Q-092) — the AI step. `run` is the Monday cron (specs §6.6) and the developer's "make one now"
 * from the Convex dashboard: it takes the week's numbers (`weekly.prepare`), asks Flash-Lite to put them into words
 * when allowed (the numbers alone, through `redact()` — CLAUDE.md rule 4), and keeps the result (`weekly.store`). An AI
 * problem only means the card shows the numbers without words; it is never an error.
 */
import { internal } from '../_generated/api';
import { internalAction } from '../_generated/server';
import { AI_TIMEOUT_MS } from '../intake';
import { redact } from '../rules/redaction';
import { parseSummaryReply, summaryInput } from '../rules/weekly';
import { generateJson } from './gemini';
import { summaryPayload } from './prompts';

export const run = internalAction({
  args: {},
  handler: async (ctx): Promise<null> => {
    const apiKey = process.env.GEMINI_API_KEY;
    const prepared = await ctx.runMutation(internal.weekly.prepare, { now: Date.now(), wantAi: Boolean(apiKey) });
    if (!prepared) return null;
    const { week, numbers, previous, model } = prepared;
    let text: { en: string; bn: string } | null = null;
    let call;
    if (prepared.ai && apiKey) {
      const input = redact(summaryInput({ week, numbers, previous })).text;
      const started = Date.now();
      const reply = await generateJson(apiKey, model, summaryPayload(input), AI_TIMEOUT_MS);
      text = reply.ok ? parseSummaryReply(reply.text) : null;
      call = {
        model,
        ok: text !== null,
        ...(text ? {} : { errorKind: reply.ok ? 'invalid' : reply.kind }),
        inputRedacted: input,
        output: reply.ok ? redact(reply.text).text : '',
        latencyMs: Date.now() - started,
      };
    }
    await ctx.runMutation(internal.weekly.store, { week, numbers, previous, text, ...(call ? { call } : {}) });
    return null;
  },
});
