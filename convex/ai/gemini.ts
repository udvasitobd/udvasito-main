'use node';
/**
 * The one place that talks to the Gemini API (ADR-010: Flash-Lite, the official `@google/genai` SDK, Convex Node
 * actions only). It sends exactly the payload `prompts.ts` built — redacted text only — with no retries and a hard
 * timeout, and never throws: an AI problem is a fallback, never an error (specs §6.7). Errors are reduced to a kind;
 * nothing from the request or the reply is logged.
 */
import { ApiError, GoogleGenAI } from '@google/genai';

import type { AiPayload } from './prompts';

export type AiReply = { ok: true; text: string } | { ok: false; kind: 'quota' | 'timeout' | 'unavailable' };

export async function generateJson(
  apiKey: string,
  model: string,
  payload: AiPayload,
  timeoutMs: number,
): Promise<AiReply> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model,
      contents: payload.contents,
      config: {
        ...payload.config,
        systemInstruction: payload.systemInstruction,
        // The local timer is the time limit. `httpOptions.timeout` would also send a server deadline, and Gemini
        // refuses any deadline under 10 s (400 INVALID_ARGUMENT), so every call failed with it (2026-11-29).
        abortSignal: controller.signal,
        httpOptions: { retryOptions: { attempts: 1 } },
      },
    });
    const text = response.text;
    return text ? { ok: true, text } : { ok: false, kind: 'unavailable' };
  } catch (error) {
    if (controller.signal.aborted) return { ok: false, kind: 'timeout' };
    if (error instanceof ApiError && error.status === 429) return { ok: false, kind: 'quota' };
    return { ok: false, kind: 'unavailable' };
  } finally {
    clearTimeout(timer);
  }
}
