/**
 * `admin.usage.*` — specs §6.4, SCR-A08 (PRD F-911, ADRs §3, PRD §7 degradation order; story A13; Q-067).
 *
 * `get`: one row per service of the ADRs §3 budget that has a place to watch, in that order — the measured value
 * against its free limit where we measure it (the Gemini models live; the rest from the nightly count or, for EAS
 * Update users, an admin's monthly entry), always with a link to the provider's own dashboard. Status: OK, warning
 * from S-30 `usageWarnPct`, critical from `usageCriticalPct`. Plus what is degraded now (AI first, PRD §7).
 * Cloudinary joins the list with the share cards that use it (P7). The numbers are the whole platform's; a practice
 * admin sees them and cannot enter a count.
 * `setEasUpdateUsers`: a real admin types this month's EAS Update monthly active users from the Expo dashboard
 * (there is no free API); audited.
 */
import { v } from 'convex/values';

import { writeAudit } from '../_lib/audit';
import { adminMutation, adminQuery } from '../_lib/auth';
import { appError, validationError } from '../_lib/errors';
import { getSettings } from '../_lib/settings';
import { aiQuotaUsed, latestCounter, putCounter } from '../_lib/usage';
import { aiQuotaState, pacificDate, pacificDayBounds } from '../rules/aiQuota';
import { dhakaMonth, usagePct, usageStatus, type UsageStatus } from '../rules/usage';
import { aiFeaturesInUse } from './ai';

const CONVEX = 'https://dashboard.convex.dev';
const AI_STUDIO = 'https://aistudio.google.com';
const EXPO = 'https://expo.dev';
const CLOUDFLARE = 'https://dash.cloudflare.com';
const SENTRY = 'https://sentry.io';

/** The most EAS Update users an admin can enter — far above any free or paid tier. */
const MAX_USERS = 10_000_000;

export type UsageService =
  | 'convexCalls'
  | 'convexStorage'
  | 'convexFiles'
  | 'convexIo'
  | 'geminiLite'
  | 'geminiFlash'
  | 'push'
  | 'easBuild'
  | 'easUpdate'
  | 'cloudflare'
  | 'sentry';

type Meter = { used: number; limit: number; pct: number; status: UsageStatus };
type Detail =
  | { kind: 'requests'; posted: number }
  | { kind: 'events'; rows: number }
  | { kind: 'model'; model: string }
  | { kind: 'push'; expo: number; web: number; failed: number }
  | { kind: 'eas'; month: string };

export type UsageRow = {
  service: UsageService;
  link: string;
  /** The free limit we measure against (from settings), shown before the first count; null when only in words. */
  limit: number | null;
  /** Against a free limit; null where the provider has no limit or we cannot measure it. */
  meter: Meter | null;
  /** The Dhaka day (or "YYYY-MM" month) the count is for; null when live or never counted. */
  measuredFor: string | null;
  detail: Detail | null;
};

export const get = adminQuery({
  args: {},
  handler: async (ctx) => {
    const settings = await getSettings(ctx);
    const { usageWarnPct: warnPct, usageCriticalPct: criticalPct } = settings;
    const limits = settings['usage.limits'];
    const now = Date.now();
    const meter = (used: number, limit: number): Meter => ({
      used,
      limit,
      pct: usagePct(used, limit),
      status: usageStatus(used, limit, warnPct, criticalPct),
    });
    const counter = (service: string, metric: string) => latestCounter(ctx, service, metric);

    const posted = await counter('requests', 'posted');
    const eventsRows = await counter('convex_storage', 'events_rows');
    const eventsBytes = await counter('convex_storage', 'events_bytes');
    const files = await counter('convex_files', 'bytes');
    const expo = await counter('push', 'expo_sent');
    const web = await counter('push', 'webpush_sent');
    const failed = await counter('push', 'failed');
    const easUsers = await counter('eas_update', 'users');

    const quotaDay = pacificDate(now);
    const models = settings['ai.models'];
    const aiLimits = settings['ai.limits'];
    const liteUsed = await aiQuotaUsed(ctx, quotaDay, models.lite);
    const flashUsed = await aiQuotaUsed(ctx, quotaDay, models.flash);

    const rows: UsageRow[] = [
      {
        service: 'convexCalls',
        link: CONVEX,
        limit: null,
        meter: null,
        measuredFor: posted?.day ?? null,
        detail: posted ? { kind: 'requests', posted: posted.value } : null,
      },
      {
        service: 'convexStorage',
        link: CONVEX,
        limit: limits.dbStorageBytes,
        meter: eventsBytes ? meter(eventsBytes.value, limits.dbStorageBytes) : null,
        measuredFor: eventsBytes?.day ?? null,
        detail: eventsRows ? { kind: 'events', rows: eventsRows.value } : null,
      },
      {
        service: 'convexFiles',
        link: CONVEX,
        limit: limits.fileStorageBytes,
        meter: files ? meter(files.value, limits.fileStorageBytes) : null,
        measuredFor: files?.day ?? null,
        detail: null,
      },
      { service: 'convexIo', link: CONVEX, limit: null, meter: null, measuredFor: null, detail: null },
      {
        service: 'geminiLite',
        link: AI_STUDIO,
        limit: aiLimits.liteDaily,
        meter: meter(liteUsed, aiLimits.liteDaily),
        measuredFor: null,
        detail: { kind: 'model', model: models.lite },
      },
      {
        service: 'geminiFlash',
        link: AI_STUDIO,
        limit: aiLimits.flashDaily,
        meter: meter(flashUsed, aiLimits.flashDaily),
        measuredFor: null,
        detail: { kind: 'model', model: models.flash },
      },
      {
        service: 'push',
        link: EXPO,
        limit: null,
        meter: null,
        measuredFor: expo?.day ?? null,
        detail: expo ? { kind: 'push', expo: expo.value, web: web?.value ?? 0, failed: failed?.value ?? 0 } : null,
      },
      { service: 'easBuild', link: EXPO, limit: null, meter: null, measuredFor: null, detail: null },
      {
        service: 'easUpdate',
        link: EXPO,
        limit: limits.easUpdateUsers,
        meter: easUsers ? meter(easUsers.value, limits.easUpdateUsers) : null,
        measuredFor: easUsers?.day ?? null,
        detail: easUsers ? { kind: 'eas', month: easUsers.day } : null,
      },
      { service: 'cloudflare', link: CLOUDFLARE, limit: null, meter: null, measuredFor: null, detail: null },
      { service: 'sentry', link: SENTRY, limit: null, meter: null, measuredFor: null, detail: null },
    ];

    // PRD §7: AI is the first to go. Images (share cards) and non-essential pages have no switch yet.
    const aiOff = aiFeaturesInUse(settings).filter((f) => !settings['ai.features'][f]);
    const aiState = aiQuotaState(liteUsed, aiLimits.liteDaily, settings.aiFallbackPct);

    return {
      canChange: !ctx.caller.isDemo,
      warnPct,
      criticalPct,
      month: dhakaMonth(now),
      aiResetsAt: pacificDayBounds(now).end,
      rows,
      degraded: { aiOff, aiState, fallbackPct: settings.aiFallbackPct },
    };
  },
});

/** This month's EAS Update monthly active users, typed by a real admin from the Expo dashboard; audited. */
export const setEasUpdateUsers = adminMutation({
  args: { users: v.number() },
  handler: async (ctx, { users }) => {
    const { caller } = ctx;
    // The count is the whole platform's; the practice area only looks (Q-067).
    if (caller.isDemo) throw appError('ERR_FORBIDDEN');
    if (!Number.isInteger(users) || users < 0 || users > MAX_USERS) {
      throw validationError({ field: 'users', messageKey: 'admin.usageEasInvalid' });
    }
    const month = dhakaMonth(Date.now());
    const before = await latestCounter(ctx, 'eas_update', 'users');
    await putCounter(ctx, 'eas_update', 'users', month, users);
    await writeAudit(ctx, {
      actor: { profileId: caller.profile._id, role: caller.role },
      isDemo: false,
      action: 'usage_recorded',
      targetType: 'usage',
      targetId: 'eas_update.users',
      meta: { month, ...(before?.day === month ? { from: String(before.value) } : { from: '—' }), to: String(users) },
    });
    return null;
  },
});
