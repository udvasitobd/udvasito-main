/**
 * SCR-A10 editing (Q-088): the fields a setting is changed with, from the shape of its current value, and the value
 * they give back. Pure, so the dialog only lays the fields out. The server checks the result again (range, format,
 * cross-checks); here only "is it a number at all" is caught, field by field.
 */
import { toLatinDigits } from '@/lib/phone';

/** A number (with its range), a yes/no, a group of numbers / yes/no / clock times by field, or a list of numbers. */
export type EditShape =
  | { kind: 'number' }
  | { kind: 'switch' }
  | { kind: 'numbers'; fields: string[] }
  | { kind: 'switches'; fields: string[] }
  | { kind: 'clocks'; fields: string[] }
  | { kind: 'list' };

/** What the fields hold while the admin types: numbers and clock times as text, switches as yes/no. */
export type Draft = Record<string, string | boolean>;

/** The one field of a plain value (a number, a yes/no or a list). */
export const VALUE = 'value';

/** Switches the screen never changes (the screen's own — Q-088). */
const FIXED_SWITCHES: Record<string, readonly string[]> = { features: ['settingsEdit'] };

const isClock = (text: unknown) => typeof text === 'string' && /^\d{2}:\d{2}$/.test(text);

/** How `value` (the setting `key`'s current value) is edited, or null when the screen has no fields for it. */
export function editShape(key: string, value: unknown): EditShape | null {
  if (typeof value === 'number') return { kind: 'number' };
  if (typeof value === 'boolean') return { kind: 'switch' };
  if (Array.isArray(value)) return value.every((item) => typeof item === 'number') ? { kind: 'list' } : null;
  if (value === null || typeof value !== 'object') return null;
  const entries = Object.entries(value);
  if (entries.length === 0) return null;
  const fields = entries.map(([field]) => field);
  if (entries.every(([, inner]) => typeof inner === 'number')) return { kind: 'numbers', fields };
  if (entries.every(([, inner]) => typeof inner === 'boolean')) {
    const fixed = FIXED_SWITCHES[key] ?? [];
    return { kind: 'switches', fields: fields.filter((field) => !fixed.includes(field)) };
  }
  if (entries.every(([, inner]) => isClock(inner))) return { kind: 'clocks', fields };
  return null;
}

/** The fields filled with `value`. */
export function draftOf(shape: EditShape, value: unknown): Draft {
  switch (shape.kind) {
    case 'number':
      return { [VALUE]: String(value) };
    case 'switch':
      return { [VALUE]: value === true };
    case 'list':
      return { [VALUE]: (value as number[]).join(', ') };
    case 'numbers':
    case 'clocks':
    case 'switches': {
      const record = value as Record<string, unknown>;
      const draft: Draft = {};
      for (const field of shape.fields) {
        const inner = record[field];
        draft[field] = shape.kind === 'switches' ? inner === true : String(inner);
      }
      return draft;
    }
  }
}

/** A typed number, Bangla digits too; null when it is not one. */
function numberOf(text: string): number | null {
  const cleaned = toLatinDigits(text).trim();
  if (cleaned === '') return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

export type Built = { ok: true; value: unknown } | { ok: false; fields: string[] };

/**
 * The value the fields give, on top of `current` (a group keeps the fields the screen does not show, such as the
 * screen's own switch), or the fields that do not hold a number.
 */
export function valueOf(shape: EditShape, draft: Draft, current: unknown): Built {
  const text = (field: string) => String(draft[field] ?? '');
  switch (shape.kind) {
    case 'number': {
      const n = numberOf(text(VALUE));
      return n === null ? { ok: false, fields: [VALUE] } : { ok: true, value: n };
    }
    case 'switch':
      return { ok: true, value: draft[VALUE] === true };
    case 'list': {
      const items = text(VALUE).split(/[,،]/).map(numberOf);
      return items.some((n) => n === null) ? { ok: false, fields: [VALUE] } : { ok: true, value: items };
    }
    case 'numbers': {
      const out: Record<string, unknown> = { ...(current as Record<string, unknown>) };
      const bad: string[] = [];
      for (const field of shape.fields) {
        const n = numberOf(text(field));
        if (n === null) bad.push(field);
        else out[field] = n;
      }
      return bad.length > 0 ? { ok: false, fields: bad } : { ok: true, value: out };
    }
    case 'switches': {
      const out: Record<string, unknown> = { ...(current as Record<string, unknown>) };
      for (const field of shape.fields) out[field] = draft[field] === true;
      return { ok: true, value: out };
    }
    case 'clocks': {
      const out: Record<string, unknown> = { ...(current as Record<string, unknown>) };
      const bad = shape.fields.filter((field) => !isClock(text(field)));
      for (const field of shape.fields) out[field] = text(field);
      return bad.length > 0 ? { ok: false, fields: bad } : { ok: true, value: out };
    }
  }
}
