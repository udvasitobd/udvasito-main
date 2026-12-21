/**
 * `admin.ai.*` — specs §6.4, SCR-A07 (PRD F-902, §6.3; story A04; Q-066).
 *
 * `status`: each AI feature that exists in this version — its switch, calls and failures in the current quota day
 * (the free tier resets at midnight Pacific time) and its last error — plus the models, today's use of each model's
 * free limit and where that stands against the PRD §6.3 cut-off. The switches and the quota belong to the whole
 * platform, so they are the same in both worlds; only a real admin changes a switch (`setFeature`, audited).
 * `log`: the AI calls of the caller's world, newest first, with the redacted input and the output cut to 200
 * characters — never a person's id, name or number.
 */
import { paginationOptsValidator } from 'convex/server';
import { v } from 'convex/values';

import type { Doc } from '../_generated/dataModel';
import type { QueryCtx } from '../_generated/server';
import { writeAudit } from '../_lib/audit';
import { adminMutation, adminQuery } from '../_lib/auth';
import { appError } from '../_lib/errors';
import { getSettings } from '../_lib/settings';
import { aiQuotaUsed } from '../_lib/usage';
import { aiQuotaState, pacificDate, pacificDayBounds } from '../rules/aiQuota';
import type { Settings } from '../rules/settings';

/**
 * The AI features this version has; the others join the list with their features (P7) — no switch that does nothing.
 * The weekly summary is listed while `features.weeklySummary` is on (Q-092), the "Can I donate?" assistant while
 * `features.assistant` is (Q-101).
 */
const BUILT_AI_FEATURES = ['intake', 'assistant', 'summary'] as const;
type BuiltFeature = (typeof BUILT_AI_FEATURES)[number];
const feature = v.union(...BUILT_AI_FEATURES.map((f) => v.literal(f)));

/** The AI features people can meet now: built, and their own switch on. */
export function aiFeaturesInUse(settings: Settings): BuiltFeature[] {
  const { assistant, weeklySummary } = settings.features;
  return BUILT_AI_FEATURES.filter((name) => ({ intake: true, assistant, summary: weeklySummary })[name]);
}

/** SCR-A07 shows the first 200 characters of each text. */
const LOG_PREVIEW = 200;

async function featureToday(ctx: QueryCtx, name: BuiltFeature, start: number) {
  const count = async (ok: boolean) =>
    (
      await ctx.db
        .query('aiCalls')
        .withIndex('by_feature_ok', (q) => q.eq('feature', name).eq('ok', ok).gte('_creationTime', start))
        .collect()
    ).length;
  const lastError = await ctx.db
    .query('aiCalls')
    .withIndex('by_feature_ok', (q) => q.eq('feature', name).eq('ok', false))
    .order('desc')
    .first();
  const failures = await count(false);
  return {
    callsToday: (await count(true)) + failures,
    failuresToday: failures,
    lastError: lastError ? { kind: lastError.errorKind ?? 'unavailable', at: lastError._creationTime } : null,
  };
}

export const status = adminQuery({
  args: {},
  handler: async (ctx) => {
    const settings = await getSettings(ctx);
    const now = Date.now();
    const { start, end } = pacificDayBounds(now);
    const day = pacificDate(now);
    const models = settings['ai.models'];
    const limits = settings['ai.limits'];
    const fallbackPct = settings.aiFallbackPct;

    const features = [];
    for (const name of aiFeaturesInUse(settings)) {
      features.push({
        feature: name,
        enabled: settings['ai.features'][name],
        ...(await featureToday(ctx, name, start)),
      });
    }
    const usage = async (model: string, limit: number) => {
      const used = await aiQuotaUsed(ctx, day, model);
      return { model, used, limit, state: aiQuotaState(used, limit, fallbackPct) };
    };
    return {
      canChange: !ctx.caller.isDemo,
      features,
      lite: await usage(models.lite, limits.liteDaily),
      flash: await usage(models.flash, limits.flashDaily),
      fallbackPct,
      resetsAt: end,
      logDays: settings.aiLogRetentionDays,
    };
  },
});

/** A real admin switches one AI feature on or off for everyone, at once (PRD §6.4 rule 6); audited. */
export const setFeature = adminMutation({
  args: { feature, enabled: v.boolean() },
  handler: async (ctx, args) => {
    const { caller } = ctx;
    // The switch is the real platform's; the practice area only looks (Q-066).
    if (caller.isDemo) throw appError('ERR_FORBIDDEN');
    const current = (await getSettings(ctx))['ai.features'];
    if (current[args.feature] === args.enabled) return null;
    const value = { ...current, [args.feature]: args.enabled };
    const row = await ctx.db
      .query('settings')
      .withIndex('by_key', (q) => q.eq('key', 'ai.features'))
      .unique();
    if (row) await ctx.db.patch(row._id, { value, updatedBy: caller.profile._id });
    else await ctx.db.insert('settings', { key: 'ai.features', value, updatedBy: caller.profile._id });
    await writeAudit(ctx, {
      actor: { profileId: caller.profile._id, role: caller.role },
      isDemo: false,
      action: 'ai_feature_changed',
      targetType: 'setting',
      targetId: 'ai.features',
      meta: { feature: args.feature, enabled: args.enabled },
    });
    return null;
  },
});

function logRow(row: Doc<'aiCalls'>) {
  return {
    callId: row._id,
    at: row._creationTime,
    feature: row.feature,
    model: row.model,
    ok: row.ok,
    errorKind: row.errorKind ?? null,
    latencyMs: row.latencyMs,
    input: row.inputRedacted.slice(0, LOG_PREVIEW),
    output: row.output.slice(0, LOG_PREVIEW),
  };
}

/** The AI log of the caller's world, newest first (the retention job keeps S-36 days). */
export const log = adminQuery({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, { paginationOpts }) => {
    const result = await ctx.db
      .query('aiCalls')
      .withIndex('by_world', (q) => q.eq('isDemo', ctx.caller.isDemo))
      .order('desc')
      .paginate(paginationOpts);
    return { ...result, page: result.page.map(logRow) };
  },
});
