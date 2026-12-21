'use node';
/**
 * The intake evaluation on a test deployment (`npx tsx scripts/intake-eval.ts --ai`; roadmap §3 P4 Definition of Done, §5.6
 * DEP-09). Internal: only the Convex CLI can run it, never the app.
 *
 * For each message of the test set it does what `intake.parse` does: the rules parser with this deployment's real
 * hospital list, then — only when a required field is still empty — redaction → Gemini → the checked JSON merged into
 * the empty fields (Q-052 #4). It returns both results; a message whose AI call fails keeps the rules result, as in the
 * app. Calls are spaced by the model's per-minute limit (`ai.limits`).
 *
 * It writes nothing: the test set is not anyone's request, so there are no `aiCalls` rows, events or quota counts (the
 * 40-message set uses at most 40 of the day's free calls). It needs `GEMINI_API_KEY` on the deployment.
 */
import { v } from 'convex/values';

import { internal } from '../_generated/api';
import { internalAction } from '../_generated/server';
import { INTAKE_DISTRICTS, INTAKE_UPAZILAS } from '../_lib/intakePlaces';
import { AI_TIMEOUT_MS } from '../intake';
import { evalFound, type EvalFound } from '../rules/intakeEval';
import { mergeAiIntake, readAiIntake } from '../rules/intakeMerge';
import { parseIntake, type IntakeFields, type IntakeRefData } from '../rules/intakeParser';
import { redact } from '../rules/redaction';
import { dhakaDate } from '../rules/time';
import { generateJson } from './gemini';
import { intakePayload } from './prompts';

const MINUTE_MS = 60 * 1000;

export type EvalResult = {
  id: string;
  rules: EvalFound;
  /** The form with the AI: the rules result when the AI was not needed or gave no usable answer. */
  ai: EvalFound;
  aiCalled: boolean;
  aiError?: 'invalid' | 'quota' | 'timeout' | 'unavailable';
};

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export const run = internalAction({
  args: { items: v.array(v.object({ id: v.string(), text: v.string() })), now: v.number() },
  handler: async (ctx, { items, now }): Promise<{ model: string; hospitals: number; results: EvalResult[] }> => {
    const context = await ctx.runQuery(internal.ai.usage.intakeContext, { isDemo: false });
    const refData: IntakeRefData = {
      hospitals: context.hospitals,
      districts: INTAKE_DISTRICTS,
      upazilas: INTAKE_UPAZILAS,
    };
    const names = new Map<string, string>(context.hospitals.map((h) => [h._id, h.nameEn]));
    const found = (fields: IntakeFields) => evalFound(fields, names);
    const apiKey = process.env.GEMINI_API_KEY;
    const gapMs = Math.ceil(MINUTE_MS / Math.max(1, context.liteRpm));
    let lastCallAt = 0;

    const results: EvalResult[] = [];
    for (const item of items) {
      const rules = parseIntake(item.text, refData, now);
      const result: EvalResult = { id: item.id, rules: found(rules.fields), ai: found(rules.fields), aiCalled: false };
      if (rules.missing.length > 0) {
        if (!apiKey) {
          result.aiError = 'unavailable';
        } else {
          await wait(Math.max(0, lastCallAt + gapMs - Date.now()));
          lastCallAt = Date.now();
          result.aiCalled = true;
          const payload = intakePayload(redact(item.text).text, dhakaDate(now));
          const reply = await generateJson(apiKey, context.model, payload, AI_TIMEOUT_MS);
          const read = reply.ok ? readAiIntake(reply.text) : null;
          if (read) result.ai = found(mergeAiIntake(rules, read, refData, now).fields);
          else result.aiError = reply.ok ? 'invalid' : reply.kind;
        }
      }
      results.push(result);
    }
    return { model: context.model, hospitals: context.hospitals.length, results };
  },
});
