/**
 * SCR-A10 (Q-070): how a rule setting's value is shown — split into lines (one per field of a grouped setting) of
 * pieces the screen words: a number with its unit, on / off, text, a date, a pilot district, a hidden phone number.
 * Pure, so the screen only words and lays them out.
 */
import type { PhoneMark } from '@convex/admin/settings';
import type { SettingKey } from '@convex/rules/settings';

export type Unit = 'years' | 'kg' | 'days' | 'hours' | 'minutes' | 'seconds' | 'km' | 'percent';

/** The unit of every number in a setting (all fields of a grouped one, unless `FIELD_UNIT` says otherwise). */
export const SETTING_UNIT: Partial<Record<SettingKey, Unit>> = {
  minAge: 'years',
  maxDonorAge: 'years',
  minWeightKg: 'kg',
  intervalWholeMaleDays: 'days',
  intervalWholeOtherDays: 'days',
  intervalPlateletDays: 'days',
  intervalPlateletToWholeDays: 'days',
  waveIntervalMin: 'minutes',
  volunteerHotlineDelaySec: 'seconds',
  stillComingAfterMin: 'minutes',
  stillComingBeforeNeededMin: 'minutes',
  stillComingAnswerMin: 'minutes',
  autoCloseAfterNeededHours: 'hours',
  contactVisibleAfterCloseDays: 'days',
  confirmPromptHours: 'hours',
  confirmReminderHours: 'hours',
  slipDeleteMaxDaysAfterClose: 'days',
  deletionDays: 'days',
  availabilityNudgeDays: 'days',
  usageWarnPct: 'percent',
  usageCriticalPct: 'percent',
  aiFallbackPct: 'percent',
  duplicateWindowHours: 'hours',
  neighbourKm: 'km',
  realtimeFallbackSec: 'seconds',
  reopenWindowHours: 'hours',
  purgePersonalFieldsDays: 'days',
  aiLogRetentionDays: 'days',
  tripMaxMinutes: 'minutes',
  tripUpdateSec: 'seconds',
};

/** Grouped settings whose fields have different units: `key.field` → unit. */
const FIELD_UNIT: Record<string, Unit> = { 'noShowPenalty.days': 'days', 'requestFarmingFlag.days': 'days' };

export type Piece =
  | { kind: 'number'; n: number; unit: Unit | null }
  | { kind: 'bool'; on: boolean }
  | { kind: 'text'; text: string }
  | { kind: 'date'; at: number }
  | { kind: 'place'; id: string }
  | { kind: 'phone'; set: boolean }
  | { kind: 'empty' };

/** `field` is the code name of a grouped setting's field (shown like the key); `null` for a plain value. */
export type Line = { field: string | null; pieces: Piece[] };

function piece(value: unknown, unit: Unit | null, field: string | null): Piece {
  if (typeof value === 'number') {
    return field?.endsWith('At') ? { kind: 'date', at: value } : { kind: 'number', n: value, unit };
  }
  if (typeof value === 'boolean') return { kind: 'bool', on: value };
  if (typeof value === 'string' && value !== '') return { kind: 'text', text: value };
  return { kind: 'empty' };
}

function pieces(key: SettingKey, value: unknown, field: string | null): Piece[] {
  const unit = (field ? FIELD_UNIT[`${key}.${field}`] : undefined) ?? SETTING_UNIT[key] ?? null;
  if (Array.isArray(value)) {
    if (value.length === 0) return [{ kind: 'empty' }];
    if (key === 'pilotDistrictIds') return value.map((id) => ({ kind: 'place', id: String(id) }));
    return value.map((item) => piece(item, unit, field));
  }
  return [piece(value, unit, field)];
}

export function settingLines(key: SettingKey, value: unknown, phone: PhoneMark | null): Line[] {
  if (phone?.field === null) return [{ field: null, pieces: [{ kind: 'phone', set: phone.set }] }];
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    const lines: Line[] = Object.entries(value).map(([field, inner]) => ({ field, pieces: pieces(key, inner, field) }));
    if (phone) lines.push({ field: phone.field, pieces: [{ kind: 'phone', set: phone.set }] });
    return lines;
  }
  return [{ field: null, pieces: pieces(key, value, null) }];
}
