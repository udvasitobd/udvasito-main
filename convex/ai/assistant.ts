'use node';
/**
 * "Can I donate?" assistant (F-604, Q-101) — the AI step, called only by `assistant.ask` once a call is reserved. It
 * gets the approved FAQ and the redacted question and gives back the model's raw reply; `assistant.ask` reads it
 * (`rules/assistant.readPick`). Node because the Gemini SDK runs only there (ADR-010).
 */
import { v } from 'convex/values';

import { internalAction } from '../_generated/server';
import { generateJson, type AiReply } from './gemini';
import { assistantPayload } from './prompts';

/** As intake (SCR-M02): after 8 s the screen searches the FAQ instead. */
const TIMEOUT_MS = 8000;

export const pick = internalAction({
  args: { model: v.string(), faq: v.string(), questionRedacted: v.string() },
  handler: async (_ctx, { model, faq, questionRedacted }): Promise<AiReply> => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return { ok: false, kind: 'unavailable' };
    return await generateJson(apiKey, model, assistantPayload(faq, questionRedacted), TIMEOUT_MS);
  },
});
