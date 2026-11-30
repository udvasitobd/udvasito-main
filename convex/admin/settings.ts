/**
 * SCR-A10 core · `admin.settings.list` (specs §5.2, §6; PRD F-904; story A06 core part; Q-070): every rule setting
 * with the value logic uses right now, its default, allowed range, PRD reference and the 🩺 marker. Read-only — the
 * editable version (`update`) is if-time; until then changes go through `internal.admin.ops.setSetting` (audited).
 *
 * - `state`: `default` (no row, or a row equal to the default), `changed`, or `invalid` (the stored row is out of
 *   range, so logic uses the default — the same fallback as `_lib/settings.ts`).
 * - Phone numbers never leave through here (CLAUDE.md rule 2): the helpline number and the WhatsApp number come back
 *   only as set / not set (`phone`).
 * - Pilot districts come back with their names (`places`).
 * - The practice area's admins see it too: settings are the whole platform's rules, and nothing here is personal.
 */
import type { QueryCtx } from '../_generated/server';
import { adminQuery } from '../_lib/auth';
import { checkSetting, SETTING_DEFS, SETTING_KEYS, type Range, type SettingKey } from '../rules/settings';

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
    const stored = new Map(
      (await ctx.db.query('settings').withIndex('by_key').collect()).map((row) => [row.key, row.value]),
    );
    const rows: SettingRow[] = SETTING_KEYS.map((key) => {
      const def = SETTING_DEFS[key];
      let current: unknown = def.default;
      let state: SettingState = 'default';
      if (stored.has(key)) {
        const check = checkSetting(key, stored.get(key));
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
      };
    });
    const pilot = rows.find((row) => row.key === 'pilotDistrictIds')?.value;
    return { rows, places: await placeNames(ctx, Array.isArray(pilot) ? (pilot as string[]) : []) };
  },
});
