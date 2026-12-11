/**
 * SCR-A10 · `admin.settings.list` (specs §5.2, §6; PRD F-904; story A06; Q-070): every rule setting with the value
 * logic uses right now, its default, allowed range, PRD reference and the 🩺 marker. `admin.settings.update` (Q-088,
 * while `features.settingsEdit` is on) changes one setting from the screen — checked like the CLI's
 * `internal.admin.ops.setSetting`, with a reason, audited; `lock` says why a row cannot be changed there.
 *
 * - `state`: `default` (no row, or a row equal to the default), `changed`, or `invalid` (the stored row is out of
 *   range, so logic uses the default — the same fallback as `_lib/settings.ts`).
 * - Phone numbers never leave through here (CLAUDE.md rule 2): the helpline number and the WhatsApp number come back
 *   only as set / not set (`phone`).
 * - Pilot districts come back with their names (`places`).
 * - The practice area's admins see it too: settings are the whole platform's rules, and nothing here is personal.
 */
import { v } from 'convex/values';

import type { QueryCtx } from '../_generated/server';
import { writeAudit, type AuditMeta } from '../_lib/audit';
import { adminMutation, adminQuery } from '../_lib/auth';
import { appError, validationError } from '../_lib/errors';
import { getSettings } from '../_lib/settings';
import {
  checkSetting,
  checkStored,
  crossCheck,
  FEATURE_KEYS,
  isSettingKey,
  SETTING_DEFS,
  SETTING_KEYS,
  settingLock,
  type Range,
  type SettingKey,
  type SettingLock,
} from '../rules/settings';
import { checkReason } from '../rules/validation';

export type SettingState = 'default' | 'changed' | 'invalid';

/** Where a setting holds a phone number: the whole value (`field: null`) or one field of it. */
export type PhoneMark = { field: string | null; set: boolean };

export type SettingRow = {
  key: SettingKey;
  value: unknown;
  defaultValue: unknown;
  state: SettingState;
  ref: string;
  medical: boolean;
  range: Range | null;
  phone: PhoneMark | null;
  /** Why this admin cannot change it on the screen (Q-088); null when they can. */
  lock: SettingLock | null;
};

/** Takes the phone numbers out of a setting's value (CLAUDE.md rule 2). */
export function withoutPhones(key: SettingKey, value: unknown): { value: unknown; phone: PhoneMark | null } {
  if (key === 'fallbackContactPhone') return { value: null, phone: { field: null, set: value !== '' } };
  if (key === 'verification' && value && typeof value === 'object') {
    const { whatsappNumber, ...rest } = value as Record<string, unknown>;
    return {
      value: rest,
      phone: { field: 'whatsappNumber', set: typeof whatsappNumber === 'string' && whatsappNumber !== '' },
    };
  }
  return { value, phone: null };
}

async function placeNames(ctx: QueryCtx, ids: readonly string[]) {
  const places: Record<string, { nameEn: string; nameBn: string }> = {};
  for (const id of ids) {
    const placeId = ctx.db.normalizeId('places', id);
    const place = placeId ? await ctx.db.get(placeId) : null;
    if (place) places[id] = { nameEn: place.nameEn, nameBn: place.nameBn };
  }
  return places;
}

export const list = adminQuery({
  args: {},
  handler: async (ctx) => {
    const superadmin = ctx.caller.role === 'superadmin';
    const stored = new Map(
      (await ctx.db.query('settings').withIndex('by_key').collect()).map((row) => [row.key, row.value]),
    );
    const rows: SettingRow[] = SETTING_KEYS.map((key) => {
      const def = SETTING_DEFS[key];
      let current: unknown = def.default;
      let state: SettingState = 'default';
      if (stored.has(key)) {
        const check = checkStored(key, stored.get(key));
        if (!check.ok) state = 'invalid';
        else {
          current = check.value;
          if (JSON.stringify(check.value) !== JSON.stringify(def.default)) state = 'changed';
        }
      }
      const shown = withoutPhones(key, current);
      return {
        key,
        value: shown.value,
        defaultValue: withoutPhones(key, def.default).value,
        state,
        ref: def.ref,
        medical: 'medical' in def && def.medical === true,
        range: 'range' in def && def.range ? def.range : null,
        phone: shown.phone,
        lock: settingLock(key, superadmin),
      };
    });
    const pilot = rows.find((row) => row.key === 'pilotDistrictIds')?.value;
    const features = rows.find((row) => row.key === 'features')?.value as Record<string, boolean> | undefined;
    return {
      rows,
      places: await placeNames(ctx, Array.isArray(pilot) ? (pilot as string[]) : []),
      // A practice account only looks (Q-068).
      canEdit: features?.settingsEdit === true && !ctx.caller.isDemo,
    };
  },
});

/** The switches that changed, for the audit entry ("duplicateWarning: true"). */
function changedSwitches(before: Record<string, boolean>, after: Record<string, boolean>): AuditMeta {
  const meta: AuditMeta = {};
  for (const feature of FEATURE_KEYS) if (before[feature] !== after[feature]) meta[feature] = after[feature] ?? null;
  return meta;
}

/**
 * SCR-A10 if-time (F-904, US-A06, Q-088): one setting, with a reason (VAL-18). The §5.2 range or format and the
 * cross-checks (VAL-19) as from the CLI; "Reset to default" sends the default. Only while `features.settingsEdit` is on
 * (`ERR_NOT_FOUND`); a practice account never changes the platform's rules (`ERR_DEMO_ISOLATION`); a locked row
 * (`settingLock`: the CLI's, the Practice area screen's, or 🩺 for a non-super-admin) and the `settingsEdit` switch
 * itself → `ERR_FORBIDDEN`. Audited `setting_changed` (actor, key, reason; never the value).
 */
export const update = adminMutation({
  args: { key: v.string(), value: v.any(), reason: v.string() },
  handler: async (ctx, args) => {
    const { caller } = ctx;
    const current = await getSettings(ctx);
    if (!current.features.settingsEdit) throw appError('ERR_NOT_FOUND');
    if (caller.isDemo) throw appError('ERR_DEMO_ISOLATION');
    if (!isSettingKey(args.key)) throw appError('ERR_NOT_FOUND');
    const key = args.key;
    if (settingLock(key, caller.role === 'superadmin') !== null) throw appError('ERR_FORBIDDEN');
    const reason = checkReason(args.reason);
    if (!reason.ok) throw validationError(reason.error);

    const check = checkSetting(key, args.value);
    if (!check.ok) {
      throw check.range
        ? validationError({ field: 'value', messageKey: 'validation.VAL-19.invalid', params: check.range })
        : validationError({ field: 'value', messageKey: 'admin.settingsBadValue' });
    }
    let meta: AuditMeta = { key, via: 'app' };
    if (key === 'features') {
      const after = check.value as Record<string, boolean>;
      if (after.settingsEdit !== current.features.settingsEdit) throw appError('ERR_FORBIDDEN');
      meta = { ...meta, ...changedSwitches(current.features, after) };
    }
    const problems = crossCheck({ ...current, [key]: check.value });
    if (problems.length > 0) {
      throw validationError({
        field: 'value',
        messageKey: 'admin.settingsConflict',
        params: { keys: problems.join(', ') },
      });
    }

    const row = await ctx.db
      .query('settings')
      .withIndex('by_key', (q) => q.eq('key', key))
      .unique();
    if (row) await ctx.db.patch(row._id, { value: check.value, updatedBy: caller.profile._id });
    else await ctx.db.insert('settings', { key, value: check.value, updatedBy: caller.profile._id });
    await writeAudit(ctx, {
      actor: { profileId: caller.profile._id, role: caller.role },
      isDemo: false, // settings are the platform's own
      action: 'setting_changed',
      targetType: 'setting',
      targetId: key,
      reason: reason.value,
      meta,
    });
    return null;
  },
});
