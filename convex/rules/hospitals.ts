/**
 * Hospital text rules — pure TypeScript, no Convex imports (CLAUDE.md rule 10).
 * `searchText` feeds the `search_all` search index; it is written by scripts/import-hospitals.ts and admin edits.
 */
import { insideBangladesh } from './places';
import { checkPhone, toLatinDigits, type FieldError } from './validation';

/** Splits the `;`-separated aliases column; trims, drops empties and repeats (case-insensitive), keeps order. */
export function splitAliases(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of text.split(';')) {
    const alias = raw.trim().replace(/\s+/g, ' ');
    const key = alias.toLowerCase();
    if (alias && !seen.has(key)) {
      seen.add(key);
      out.push(alias);
    }
  }
  return out;
}

/** Lower-case names + aliases, single-spaced, each term once (roadmap §5.1). */
export function hospitalSearchText(nameEn: string, nameBn: string, aliases: readonly string[]): string {
  const terms: string[] = [];
  const seen = new Set<string>();
  for (const raw of [nameEn, nameBn, ...aliases]) {
    const term = raw.trim().replace(/\s+/g, ' ').toLowerCase();
    if (term && !seen.has(term)) {
      seen.add(term);
      terms.push(term);
    }
  }
  return terms.join(' ');
}

// ── SCR-A11: the add / edit form (Q-089) ───────────────────────────────────

export const HOSPITAL_TYPES = ['hospital', 'blood_bank', 'clinic'] as const;
export type HospitalType = (typeof HOSPITAL_TYPES)[number];

/** VAL-30: each name 2–120 characters; the Bangla name has Bangla letters. */
export const HOSPITAL_NAME = { min: 2, max: 120 } as const;
/** VAL-31: up to 20 short names, each at most 40 characters. */
export const ALIASES = { max: 20, maxLength: 40 } as const;
/** VAL-34. */
export const ADDRESS_MAX_LENGTH = 200;

/** The form as typed. */
export type HospitalInput = {
  nameEn: string;
  nameBn: string;
  /** Short names separated by `;`, as in the CSV. */
  aliases: string;
  address: string;
  bloodBankPhone: string;
  lat: string;
  lng: string;
};

/** The form as stored. */
export type HospitalFields = {
  nameEn: string;
  nameBn: string;
  aliases: string[];
  address?: string;
  bloodBankPhone?: string;
  lat: number;
  lng: number;
};

const BANGLA = /[ঀ-৿]/;
/** VAL-32: a landline, `0` and an area code that is not a mobile's `01`. */
const LANDLINE = /^0[2-9]\d{5,9}$/;

const single = (text: string) => text.trim().replace(/\s+/g, ' ');

/** A typed decimal (Bangla digits too), or NaN. */
function decimal(text: string): number {
  const cleaned = toLatinDigits(text).trim();
  return cleaned === '' ? Number.NaN : Number(cleaned);
}

/** VAL-32: a mobile number (VAL-03, stored as +8801…) or a landline (stored as typed digits); empty is none. */
function bloodBankNumber(text: string): { ok: true; value: string | undefined } | { ok: false } {
  if (text.trim() === '') return { ok: true, value: undefined };
  const mobile = checkPhone(text);
  if (mobile.ok) return { ok: true, value: mobile.value };
  const digits = toLatinDigits(text).replace(/[\s\-().]/g, '');
  return LANDLINE.test(digits) ? { ok: true, value: digits } : { ok: false };
}

/** VAL-30 – VAL-34 for SCR-A11's form: every field's error at once, or the values to store. */
export function checkHospitalFields(
  input: HospitalInput,
): { ok: true; value: HospitalFields } | { ok: false; errors: FieldError[] } {
  const errors: FieldError[] = [];
  const nameEn = single(input.nameEn);
  const nameBn = single(input.nameBn);
  const nameOk = (name: string) => name.length >= HOSPITAL_NAME.min && name.length <= HOSPITAL_NAME.max;
  if (!nameOk(nameEn)) errors.push({ field: 'nameEn', messageKey: 'validation.VAL-30.invalid' });
  if (!nameOk(nameBn)) errors.push({ field: 'nameBn', messageKey: 'validation.VAL-30.invalid' });
  else if (!BANGLA.test(nameBn)) errors.push({ field: 'nameBn', messageKey: 'validation.VAL-30.bangla' });

  const aliases = splitAliases(input.aliases);
  if (aliases.length > ALIASES.max || aliases.some((alias) => alias.length > ALIASES.maxLength)) {
    errors.push({ field: 'aliases', messageKey: 'validation.VAL-31.invalid' });
  }

  const address = single(input.address);
  if (address.length > ADDRESS_MAX_LENGTH) errors.push({ field: 'address', messageKey: 'validation.VAL-34.invalid' });

  const phone = bloodBankNumber(input.bloodBankPhone);
  if (!phone.ok) errors.push({ field: 'bloodBankPhone', messageKey: 'validation.VAL-32.invalid' });

  const lat = decimal(input.lat);
  const lng = decimal(input.lng);
  if (!insideBangladesh(lat, lng)) errors.push({ field: 'location', messageKey: 'validation.VAL-33.invalid' });

  if (errors.length > 0 || !phone.ok) return { ok: false, errors };
  return {
    ok: true,
    value: {
      nameEn,
      nameBn,
      aliases,
      ...(address ? { address } : {}),
      ...(phone.value ? { bloodBankPhone: phone.value } : {}),
      lat,
      lng,
    },
  };
}
