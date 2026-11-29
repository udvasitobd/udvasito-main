'use node';
/**
 * `intake.parse` (specs §6.4, SCR-M02 "Fill the form for me", PRD §6.1–6.3). A Node action because the Gemini SDK
 * runs only there (ADR-010).
 *
 * Rules parser (with the hospital list and the places list) → only if a required field is still empty, and the switch
 * (`ai.features.intake`), S-29, the per-minute limit and the day's quota allow it: redaction → Gemini Flash-Lite →
 * the JSON checked → only the empty fields filled (Q-052 #4) → `aiCalls` row (redacted) + `ai_call` event.
 *
 * AI problems never throw (specs §6.7): the reply says `aiError` and carries what the rules found. The contact number
 * is read by code and returned as `extractedPhone` (the caller's own text, never stored or logged here); it never goes
 * to the AI.
 */
import { v } from 'convex/values';

import { internal } from './_generated/api';
import type { Id } from './_generated/dataModel';
import type { ActionCtx } from './_generated/server';
import { memberAction } from './_lib/auth';
import { validationError } from './_lib/errors';
import { INTAKE_DISTRICTS, INTAKE_UPAZILAS } from './_lib/intakePlaces';
import { rateLimitedError, rateLimiter } from './_lib/rateLimits';
import { generateJson } from './ai/gemini';
import { intakePayload } from './ai/prompts';
import type { IntakeHospitalChoice } from './ai/usage';
import { mergeAiIntake, readAiIntake, type MergedIntake } from './rules/intakeMerge';
import {
  missingOf,
  parseIntake,
  type IntakeFields,
  type IntakeNeededBy,
  type IntakeRefData,
  type RequiredIntakeField,
} from './rules/intakeParser';
import { redact } from './rules/redaction';
import { checkClientId, checkIntakeText, type Component, type RequestGroup } from './rules/request';
import { dhakaDate } from './rules/time';

/** SCR-M02 "AI working": after 8 s the form says `request.aiUnavailable`. */
export const AI_TIMEOUT_MS = 8000;
/** At most this many hospitals to choose from (specs §6.2 `hospitals.search`: top 10). */
const CHOICES_MAX = 10;

export type IntakeAiError = 'disabled' | 'quota' | 'unavailable';

export type IntakeReplyFields = {
  bloodGroup?: RequestGroup;
  component?: Component;
  isDengue?: boolean;
  units?: number;
  hospitalId?: Id<'hospitals'>;
  divisionId?: Id<'places'>;
  districtId?: Id<'places'>;
  upazilaId?: Id<'places'>;
  placeText?: string;
  neededBy?: IntakeNeededBy;
};

export type IntakeReply = {
  fields: IntakeReplyFields;
  /** The fields the AI filled — the form marks them "AI suggested" (CMP-AISuggestedField). */
  aiFields: (keyof IntakeReplyFields)[];
  /** The hospitals the text could mean (at most 10); `fields.hospitalId` is set only when there is one. */
  hospitalCandidates: IntakeHospitalChoice[];
  missing: RequiredIntakeField[];
  aiUsed: boolean;
  aiError?: IntakeAiError;
  extractedPhone?: string;
};

type AiInput = {
  text: string;
  rules: MergedIntake;
  refData: IntakeRefData;
  now: number;
  profileId: Id<'profiles'>;
  isDemo: boolean;
  clientId: string;
  model: string;
  source: 'voice' | 'text' | 'paste';
};

/** One AI call, if allowed; the merged fields, or why there are none. Never throws. */
async function fillWithAi(ctx: ActionCtx, input: AiInput): Promise<MergedIntake | IntakeAiError> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return 'unavailable';
  try {
    const reserved = await ctx.runMutation(internal.ai.usage.reserveIntake, {
      profileId: input.profileId,
      clientId: input.clientId,
      model: input.model,
    });
    if (reserved !== 'ok') return 'quota';
    const redacted = redact(input.text).text;
    const started = Date.now();
    const reply = await generateJson(apiKey, input.model, intakePayload(redacted, dhakaDate(input.now)), AI_TIMEOUT_MS);
    const latencyMs = Date.now() - started;
    const read = reply.ok ? readAiIntake(reply.text) : null;
    const merged = read ? mergeAiIntake(input.rules, read, input.refData, input.now) : null;
    try {
      await ctx.runMutation(internal.ai.usage.recordIntakeCall, {
        profileId: input.profileId,
        isDemo: input.isDemo,
        model: input.model,
        ok: read !== null,
        ...(read ? {} : { errorKind: reply.ok ? 'invalid' : reply.kind }),
        inputRedacted: redacted,
        // The model is told not to repeat names or numbers; the log is redacted again all the same.
        output: reply.ok ? redact(reply.text).text : '',
        latencyMs,
        filled: merged?.aiFields.length ?? 0,
        source: input.source,
      });
    } catch {
      // A missing log row must not take the person's suggestions away.
    }
    if (merged) return merged;
    return !reply.ok && reply.kind === 'quota' ? 'quota' : 'unavailable';
  } catch {
    return 'unavailable';
  }
}

const PLACE_KEYS = ['divisionId', 'districtId', 'upazilaId'] as const;

export const parse = memberAction({
  args: {
    text: v.string(),
    lang: v.union(v.literal('en'), v.literal('bn')),
    source: v.union(v.literal('voice'), v.literal('text'), v.literal('paste')),
    clientId: v.string(),
  },
  handler: async (ctx, args): Promise<IntakeReply> => {
    const text = checkIntakeText(args.text);
    if (!text.ok) throw validationError(text.error);
    const clientId = checkClientId(args.clientId);
    if (!clientId.ok) throw validationError(clientId.error);
    const { profile, isDemo } = ctx.caller;
    const limit = await rateLimiter.limit(ctx, 'intakePerHour', { key: profile._id });
    if (!limit.ok) throw rateLimitedError(limit.retryAfter);

    const now = Date.now();
    const context = await ctx.runQuery(internal.ai.usage.intakeContext, { isDemo });
    const refData: IntakeRefData = {
      hospitals: context.hospitals,
      districts: INTAKE_DISTRICTS,
      upazilas: INTAKE_UPAZILAS,
    };
    let result: MergedIntake = { ...parseIntake(text.value, refData, now), aiFields: [] };
    let aiError: IntakeAiError | undefined;
    if (result.missing.length > 0) {
      const filled = context.enabled
        ? await fillWithAi(ctx, {
            text: text.value,
            rules: result,
            refData,
            now,
            profileId: profile._id,
            isDemo,
            clientId: clientId.value,
            model: context.model,
            source: args.source,
          })
        : 'disabled';
      if (typeof filled === 'string') aiError = filled;
      else result = filled;
    }

    // Places were matched by code (the bundled list); the form needs their ids. A code the table lacks is dropped.
    const { contactPhone, ...found } = result.fields;
    const fields: IntakeFields = { ...found };
    const codes = PLACE_KEYS.map((key) => fields[key]).filter((code): code is string => code !== undefined);
    if (codes.length > 0) {
      const ids = await ctx.runQuery(internal.ai.usage.placeIds, { codes });
      for (const key of PLACE_KEYS) {
        const code = fields[key];
        if (code === undefined) continue;
        if (ids[code]) fields[key] = ids[code];
        else delete fields[key];
      }
    }
    const candidateIds = result.hospitalCandidates.slice(0, CHOICES_MAX) as Id<'hospitals'>[];
    const hospitalCandidates =
      candidateIds.length > 0 ? await ctx.runQuery(internal.ai.usage.hospitalChoices, { ids: candidateIds }) : [];
    const aiFields = result.aiFields.filter(
      (key): key is keyof IntakeReplyFields => key !== 'contactPhone' && fields[key] !== undefined,
    );
    return {
      fields: fields as IntakeReplyFields,
      aiFields,
      hospitalCandidates,
      missing: missingOf(fields),
      aiUsed: aiFields.length > 0,
      ...(aiError !== undefined ? { aiError } : {}),
      ...(contactPhone !== undefined ? { extractedPhone: contactPhone } : {}),
    };
  },
});
