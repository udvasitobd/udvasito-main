/**
 * Bangladeshi mobile numbers written inside free text — pure TypeScript, no Convex imports. Shared by redaction
 * (server, PRD §6.2 rule 1) and the intake parser (on the device too: the contact number of a pasted post is read by
 * code, never by AI). No lookbehind, so the patterns run on every JavaScript engine the app ships on.
 *
 * Forms: +880 / 880 / 00880 / 01… / 1… (the 0 of 880 doubles as the national 0), up to three spaces, dashes of any
 * kind (- – —), underscores, dots or brackets between digits ("01712 - 345678"), Latin or Bangla digits.
 */
import { toLatinDigits } from './validation';

/** Between two digits of a number: spaces, any dash (U+2010–U+2015), underscores, dots, brackets. */
const SEP = '[\\s\\-\\u2010-\\u2015_.()]{0,3}';
const CORE = `(?:(?:\\+|00)${SEP})?(?:88${SEP})?(?:0${SEP})?1${SEP}[3-9](?:${SEP}[0-9]){8}`;
/** Group 1: the character before (or the start); group 2: the number. */
const MOBILE = new RegExp(`(^|[^0-9])(${CORE})(?![0-9])`, 'g');

export type Span = { start: number; end: number };

/**
 * Where the mobile numbers are in `text` (NFC). Bangla digits are single UTF-16 units, so positions on the
 * Latin-digit copy are positions in the text.
 */
export function mobileSpans(text: string): Span[] {
  const spans: Span[] = [];
  for (const m of toLatinDigits(text).matchAll(MOBILE)) {
    const start = (m.index ?? 0) + (m[1] ?? '').length;
    spans.push({ start, end: start + (m[2] ?? '').length });
  }
  return spans;
}

/** The Bangladeshi mobile numbers written in a text, in the stored form `+8801XXXXXXXXX`, each once, in order. */
export function mobileNumbersIn(text: string): string[] {
  const nfc = text.normalize('NFC');
  const latin = toLatinDigits(nfc);
  const found: string[] = [];
  for (const span of mobileSpans(nfc)) {
    let national = latin.slice(span.start, span.end).replace(/[^0-9]/g, '');
    if (national.startsWith('880')) national = `0${national.slice(3)}`;
    else if (national.startsWith('88')) national = national.slice(2);
    if (national.startsWith('1')) national = `0${national}`;
    const stored = `+88${national}`;
    if (/^01[3-9][0-9]{8}$/.test(national) && !found.includes(stored)) found.push(stored);
  }
  return found;
}

/** The text with every mobile number replaced (`mask`), and how many there were. */
export function maskMobiles(text: string, mask: string): { text: string; count: number } {
  const spans = mobileSpans(text);
  let out = text;
  for (const span of [...spans].reverse()) out = out.slice(0, span.start) + mask + out.slice(span.end);
  return { text: out, count: spans.length };
}
