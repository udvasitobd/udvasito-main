/**
 * Practice area rules (specs SCR-A09, SCR-O02, VAL-27; PRD F-912; ADRs D-R4; Q-059–Q-061, Q-068). Pure.
 *
 * A practice account signs in with its Practice ID (`P-07`) and a 6-digit PIN. Better Auth knows it as the address
 * `p-07@practice.udvasito.invalid` (`.invalid` can never receive mail, RFC 2606); the PIN is its password.
 */
import { toLatinDigits } from './validation';

export const PRACTICE_EMAIL_DOMAIN = 'practice.udvasito.invalid';
export const PIN_LENGTH = 6;

const PRACTICE_ID = /^P-(\d{2})$/;
const PRACTICE_EMAIL = /^p-(\d{2})@practice\.udvasito\.invalid$/;

/**
 * 5 wrong PINs within 15 minutes lock that Practice ID for 15 minutes from the 5th (specs `/api/auth/*`, D-R4,
 * Q-059 point 5) — fixed by specs like the other rate limits in `_lib/rateLimits.ts`.
 */
export const PIN_TRIES = 5;
export const PIN_LOCK_MS = 15 * 60_000;

export type PinState = { pinFailures?: number[]; pinLockedUntil?: number };

/** True while the ID is locked. */
export function pinLocked(state: PinState, now: number): boolean {
  return (state.pinLockedUntil ?? 0) > now;
}

/** The ID's state after a wrong PIN: the failures of the last 15 minutes, and the lock when this was the 5th. */
export function afterWrongPin(state: PinState, now: number): { pinFailures: number[]; pinLockedUntil?: number } {
  const recent = [...(state.pinFailures ?? []).filter((at) => at > now - PIN_LOCK_MS), now];
  if (recent.length >= PIN_TRIES) return { pinFailures: [], pinLockedUntil: now + PIN_LOCK_MS };
  return {
    pinFailures: recent,
    ...(state.pinLockedUntil !== undefined ? { pinLockedUntil: state.pinLockedUntil } : {}),
  };
}

/** `P-07` → `p-07@practice.udvasito.invalid`. */
export function practiceEmail(practiceId: string): string {
  return `${practiceId.toLowerCase()}@${PRACTICE_EMAIL_DOMAIN}`;
}

/** The Practice ID of a practice sign-in address, or null for any other address. */
export function practiceIdFromEmail(email: string): string | null {
  const match = PRACTICE_EMAIL.exec(email.trim().toLowerCase());
  return match ? `P-${match[1]}` : null;
}

/** The lowest free Practice ID from `P-01` up to `max` (the `practiceAccountsMax` setting), or null when all are used. */
export function nextPracticeId(taken: readonly string[], max: number): string | null {
  const used = new Set(taken);
  for (let n = 1; n <= Math.min(max, 99); n += 1) {
    const id = `P-${String(n).padStart(2, '0')}`;
    if (!used.has(id)) return id;
  }
  return null;
}

/** Sort order of the practice accounts table. */
export function comparePracticeIds(a: string, b: string): number {
  return a.localeCompare(b, 'en');
}

/**
 * VAL-27: the ID as `P-` + two digits, the PIN exactly 6 digits; Bangla digits, spaces and a lower-case `p` are
 * accepted. Null when either does not fit ("Check the Practice ID and PIN on your card.").
 */
export function parsePracticeSignIn(id: string, pin: string): { practiceId: string; pin: string } | null {
  const practiceId = toLatinDigits(id).replace(/\s+/g, '').toUpperCase();
  const digits = toLatinDigits(pin).replace(/\s+/g, '');
  if (!PRACTICE_ID.test(practiceId) || !new RegExp(`^\\d{${PIN_LENGTH}}$`).test(digits)) return null;
  return { practiceId, pin: digits };
}

/**
 * A uniformly random 6-digit PIN from 32-bit random values (`next` reads the crypto generator). Values at or above
 * the largest multiple of 10^6 are skipped, so every PIN is equally likely.
 */
export function pinFromRandom(next: () => number): string {
  const range = 10 ** PIN_LENGTH;
  const limit = Math.floor(2 ** 32 / range) * range;
  for (;;) {
    const value = next() >>> 0;
    if (value < limit) return String(value % range).padStart(PIN_LENGTH, '0');
  }
}

/** Bangladesh's bounding box: the practice hospital's point must lie inside it (Q-068). */
export const BANGLADESH_BOUNDS = { minLat: 20.5, maxLat: 26.7, minLng: 88.0, maxLng: 92.7 } as const;

export function inBangladesh(lat: number, lng: number): boolean {
  const b = BANGLADESH_BOUNDS;
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= b.minLat &&
    lat <= b.maxLat &&
    lng >= b.minLng &&
    lng <= b.maxLng
  );
}

/**
 * The practice hospital's names (Q-061) — stored in `hospitals` like any other hospital. The short names let a judge
 * say it the way people do, "অনুশীলন হাসপাতাল", and still get the place filled in (Q-100).
 */
export const PRACTICE_HOSPITAL = {
  nameEn: 'UDVASITO Practice Hospital',
  nameBn: 'উদ্ভাসিত অনুশীলন হাসপাতাল',
  aliases: ['Practice Hospital', 'অনুশীলন হাসপাতাল', 'প্র্যাকটিস হাসপাতাল', 'প্র্যাক্টিস হাসপাতাল'],
} as const;
