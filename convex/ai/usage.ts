/**
 * The database side of AI intake (specs §6.4 `intake.parse`, PRD §6.3): what the action needs to read, the quota it
 * reserves before every AI call, and the log it writes after. Internal — only `intake.parse` calls these.
 *
 * Reserving is one transaction: S-29 (`aiIntakeCallsPerRequest`, per person and draft — Q-052 #3), the per-minute
 * limit and the daily count of the model (`ai.limits`; intake may use 100 % of it, PRD §6.3) are all checked before
 * any is spent, so a refused call costs nothing.
 */
import { DAY, MINUTE } from '@convex-dev/rate-limiter';
import { v } from 'convex/values';

import type { Id } from '../_generated/dataModel';
import { internalMutation, internalQuery } from '../_generated/server';
import { logEvent } from '../_lib/events';
import { rateLimiter } from '../_lib/rateLimits';
import { getSettings } from '../_lib/settings';
import { pacificDate } from '../rules/aiQuota';

/** The AI log keeps this much of each text (specs SCR-A: the admin log shows the first 200 characters). */
const LOG_TEXT_MAX = 2000;

export type IntakeHospitalRow = {
  _id: Id<'hospitals'>;
  nameEn: string;
  nameBn: string;
  aliases: string[];
  divisionId: Id<'places'>;
  districtId: Id<'places'>;
  upazilaId: Id<'places'>;
};

/**
 * The active hospitals of the caller's area (real or practice), the intake switch, the model and its per-minute limit
 * (the evaluation spaces its calls by it).
 */
export const intakeContext = internalQuery({
  args: { isDemo: v.boolean() },
  handler: async (
    ctx,
    { isDemo },
  ): Promise<{ enabled: boolean; model: string; liteRpm: number; hospitals: IntakeHospitalRow[] }> => {
    const settings = await getSettings(ctx);
    const rows = await ctx.db
      .query('hospitals')
      .withIndex('by_district', (q) => q.eq('isDemo', isDemo).eq('active', true))
      .collect();
    return {
      enabled: settings['ai.features'].intake,
      model: settings['ai.models'].lite,
      liteRpm: settings['ai.limits'].liteRpm,
      hospitals: rows.map((h) => ({
        _id: h._id,
        nameEn: h.nameEn,
        nameBn: h.nameBn,
        aliases: h.aliases,
        divisionId: h.divisionId,
        districtId: h.districtId,
        upazilaId: h.upazilaId,
      })),
    };
  },
});

export type IntakeHospitalChoice = {
  _id: Id<'hospitals'>;
  nameEn: string;
  nameBn: string;
  divisionId: Id<'places'>;
  districtId: Id<'places'>;
  upazila: { _id: Id<'places'>; nameEn: string; nameBn: string } | null;
};

/** The hospitals a text could mean, as the form shows them (the `hospitals.search` shape, without the point). */
export const hospitalChoices = internalQuery({
  args: { ids: v.array(v.id('hospitals')) },
  handler: async (ctx, { ids }): Promise<IntakeHospitalChoice[]> => {
    const choices: IntakeHospitalChoice[] = [];
    for (const id of ids) {
      const hospital = await ctx.db.get(id);
      if (!hospital) continue;
      const upazila = await ctx.db.get(hospital.upazilaId);
      choices.push({
        _id: hospital._id,
        nameEn: hospital.nameEn,
        nameBn: hospital.nameBn,
        divisionId: hospital.divisionId,
        districtId: hospital.districtId,
        upazila: upazila ? { _id: upazila._id, nameEn: upazila.nameEn, nameBn: upazila.nameBn } : null,
      });
    }
    return choices;
  },
});

/** Place ids for place codes (`by_code`); a code not in the table is left out. */
export const placeIds = internalQuery({
  args: { codes: v.array(v.string()) },
  handler: async (ctx, { codes }): Promise<Record<string, Id<'places'>>> => {
    const ids: Record<string, Id<'places'>> = {};
    for (const code of new Set(codes)) {
      const place = await ctx.db
        .query('places')
        .withIndex('by_code', (q) => q.eq('code', code))
        .first();
      if (place) ids[code] = place._id;
    }
    return ids;
  },
});

/** One AI call for this person's draft, if S-29, the per-minute limit and the day's quota all allow it. */
export const reserveIntake = internalMutation({
  args: { profileId: v.id('profiles'), clientId: v.string(), model: v.string() },
  handler: async (ctx, { profileId, clientId, model }): Promise<'ok' | 'quota'> => {
    const settings = await getSettings(ctx);
    const perDraft = settings.aiIntakeCallsPerRequest;
    const { liteDaily, liteRpm } = settings['ai.limits'];
    if (perDraft < 1 || liteDaily < 1 || liteRpm < 1) return 'quota';
    const draft = {
      key: `${profileId}:${clientId}`,
      config: { kind: 'fixed window', rate: perDraft, period: DAY },
    } as const;
    const minute = { key: model, config: { kind: 'fixed window', rate: liteRpm, period: MINUTE } } as const;
    if (!(await rateLimiter.check(ctx, 'aiIntakePerDraft', draft)).ok) return 'quota';
    if (!(await rateLimiter.check(ctx, 'aiPerMinute', minute)).ok) return 'quota';
    const day = pacificDate(Date.now());
    const quota = await ctx.db
      .query('aiQuota')
      .withIndex('by_day_model', (q) => q.eq('day', day).eq('model', model))
      .unique();
    if ((quota?.count ?? 0) >= liteDaily) return 'quota';
    await rateLimiter.limit(ctx, 'aiIntakePerDraft', draft);
    await rateLimiter.limit(ctx, 'aiPerMinute', minute);
    if (quota) await ctx.db.patch(quota._id, { count: quota.count + 1 });
    else await ctx.db.insert('aiQuota', { day, model, count: 1 });
    return 'ok';
  },
});

/**
 * The AI log row (`aiCalls`, redacted input — PRD §6.2 rule 5, kept S-36 days) and the `ai_call` event (ids and
 * enums only). The caller passes text that has been through `redact()`.
 */
export const recordIntakeCall = internalMutation({
  args: {
    profileId: v.id('profiles'),
    isDemo: v.boolean(),
    model: v.string(),
    ok: v.boolean(),
    errorKind: v.optional(v.string()),
    inputRedacted: v.string(),
    output: v.string(),
    latencyMs: v.number(),
    filled: v.number(),
    source: v.union(v.literal('voice'), v.literal('text'), v.literal('paste')),
  },
  handler: async (ctx, args): Promise<null> => {
    await ctx.db.insert('aiCalls', {
      feature: 'intake',
      model: args.model,
      ok: args.ok,
      ...(args.errorKind !== undefined ? { errorKind: args.errorKind } : {}),
      inputRedacted: args.inputRedacted.slice(0, LOG_TEXT_MAX),
      output: args.output.slice(0, LOG_TEXT_MAX),
      latencyMs: args.latencyMs,
      profileId: args.profileId,
      isDemo: args.isDemo,
    });
    await logEvent(ctx, {
      name: 'ai_call',
      isDemo: args.isDemo,
      actorRole: 'member',
      props: {
        feature: 'intake',
        model: args.model,
        ok: args.ok,
        errorKind: args.errorKind ?? null,
        latencyMs: args.latencyMs,
        filled: args.filled,
        source: args.source,
      },
    });
    return null;
  },
});
