/**
 * Redaction before every AI call — PRD §6.2, specs §6.10, CLAUDE.md rule 4. Pure TypeScript, no Convex imports.
 * Only `redact(text).text` may ever reach an AI service, and only it is logged (`aiCalls`, S-36).
 *
 * 1. Phone numbers — Bangladeshi mobiles (+880 / 880 / 01 / 1…, spaces, dashes, dots, brackets) and land lines
 *    (0 + area code), in Latin or Bangla digits → `[phone]`. The contact number of a pasted post is read by code
 *    (`mobileNumbersIn`), never by the AI.
 * 2. Names — the text after a label (patient, name, Mr., Mrs., Md., রোগী, রোগীর নাম, নাম, জনাব, বেগম, মোঃ, and the
 *    Banglish rogi / rogir nam / nam) up to the next comma, line break, `।`, `;` or `|` → `[name]`. Everything up to
 *    there goes: privacy over completeness (the rules parser has already read the full text). "Hospital name" is not
 *    a person and stays. A contact's name in brackets or after a dash right behind a number goes too
 *    ("01812345678 (Rahim)", "01812345678 - Rahim bhai"). A name with no label can't be found by code — the box
 *    asks people not to write names (`request.aiNotice`).
 * 3. Illnesses — the words of DIAGNOSIS_WORDS → `[condition]`. Dengue and platelets stay: the request needs them.
 * 4. Emails → `[email]`; ID-like numbers (10+ digits, NID groups, passports) → `[id]`.
 *
 * The counts in `removed` are numbers only — the removed values are never returned, so nothing can log them.
 */
import { toLatinDigits } from './validation';
import { escapeRegExp, WORD_PART, wordPatternSource } from './words';

export const MASK = {
  phone: '[phone]',
  name: '[name]',
  condition: '[condition]',
  email: '[email]',
  id: '[id]',
} as const;

export type Removed = { phones: number; names: number; diagnoses: number; emails: number; ids: number };
export type Redacted = { text: string; removed: Removed };

/**
 * Q-052: the maintained list of illnesses and conditions (rule 3) — in the code, not a setting, so privacy can't be
 * weakened by emptying a setting. `*` = any word starting with it. English, Banglish, Bangla.
 */
export const DIAGNOSIS_WORDS: readonly string[] = [
  // English and Banglish
  'cancer*',
  'kanser*',
  'leukemia*',
  'leukaemia*',
  'lymphoma*',
  'tumor*',
  'tumour*',
  'dialysis',
  'kidney*',
  'kidni*',
  'renal',
  'thalassemia*',
  'thalassaemia*',
  'thalasemia*',
  'surgery',
  'surgeries',
  'operation*',
  'operasion*',
  'oparation*',
  'hiv',
  'aids',
  'hepatitis*',
  'cirrhosis',
  'liver*',
  'stroke*',
  'heart*',
  'cardiac',
  'bypass',
  'caesarean*',
  'cesarean*',
  'c-section',
  'sijar*',
  'sizar*',
  'delivery',
  'pregnan*',
  'anemia*',
  'anaemia*',
  'aplastic',
  'hemophilia*',
  'haemophilia*',
  'sickle',
  'tb',
  'tuberculosis',
  'covid*',
  'diabetes',
  'diabetic',
  'accident*',
  'burn*',
  'fracture*',
  'ulcer*',
  'sepsis',
  'transplant*',
  'chemo*',
  'bleeding',
  'injur*',
  // Bangla
  'ক্যান্সার*',
  'ক্যানসার*',
  'লিউকেমিয়া*',
  'টিউমার*',
  'ডায়ালাইসিস*',
  'কিডনি*',
  'থ্যালাসেমিয়া*',
  'থ্যালাসিমিয়া*',
  'অপারেশন*',
  'অপারেশান*',
  'সার্জারি*',
  'এইচআইভি*',
  'এইডস*',
  'হেপাটাইটিস*',
  'লিভার*',
  'স্ট্রোক*',
  'হার্ট*',
  'হৃদরোগ*',
  'বাইপাস*',
  'সিজার*',
  'সিজারিয়ান*',
  'ডেলিভারি*',
  'প্রসব*',
  'গর্ভবতী*',
  'রক্তশূন্যতা*',
  'অ্যানিমিয়া*',
  'যক্ষ্মা*',
  'করোনা*',
  'ডায়াবেটিস*',
  'দুর্ঘটনা*',
  'এক্সিডেন্ট*',
  'রক্তক্ষরণ*',
  'ট্রান্সপ্লান্ট*',
  'কেমো*',
];

/** Labels a name follows (rule 2). Longer labels first, so "rogir nam" wins over "rogi". */
const NAME_LABELS: readonly string[] = [
  "patient's name",
  'patient’s name',
  'patients name',
  'patient name',
  'patient',
  'name',
  'mrs',
  'mr',
  'ms',
  'md',
  'mst',
  'rogir naam',
  'rogir nam',
  'rugir nam',
  'rogi',
  'rugi',
  'naam',
  'nam',
  'রোগীর নাম',
  'রুগীর নাম',
  'রোগী',
  'রোগি',
  'রুগী',
  'রুগি',
  'নাম',
  'জনাব',
  'বেগম',
  'মোছাঃ',
  'মোসাঃ',
  'মোঃ',
  'মো',
  'মিসেস',
  'মিস্টার',
].slice().sort((a, b) => b.length - a.length);

// ── numbers (run on a Latin-digit copy: Bangla digits are single UTF-16 units, so positions match) ──────────────

const SEP = '[\\s\\-.()]{0,2}';
const MOBILE = new RegExp(`(?<!\\d)(?:(?:\\+|00)${SEP})?(?:88${SEP})?(?:0${SEP})?1${SEP}[3-9](?:${SEP}\\d){8}(?!\\d)`, 'g');
const LANDLINE = /(?<!\d)0(?:2|[3-9]\d{1,2})[\s-]?\d{5,8}(?!\d)/g;
const LONG_NUMBER = /(?<!\d)\d{10,}(?!\d)/g;
const GROUPED_NUMBER = /(?<!\d)\d{3,6}(?:[ -]\d{1,6}){2,}(?!\d)/g;
const PASSPORT = /(?<![\p{L}\p{M}\d])[A-Za-z]{1,2}\d{7,8}(?![\p{L}\p{M}\d])/gu;
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g;

function digitCount(text: string): number {
  return text.replace(/\D/g, '').length;
}

/** Replaces the matches of `pattern` (read on the Latin-digit copy) with `mask`; returns the count. */
function maskNumbers(
  text: string,
  pattern: RegExp,
  mask: string,
  accept: (match: string) => boolean = () => true,
): { text: string; count: number } {
  const latin = toLatinDigits(text);
  const matches = [...latin.matchAll(pattern)].filter((m) => accept(m[0]));
  let out = text;
  for (const m of matches.reverse()) {
    const start = m.index ?? 0;
    out = out.slice(0, start) + mask + out.slice(start + m[0].length);
  }
  return { text: out, count: matches.length };
}

/** The Bangladeshi mobile numbers written in a text, in the stored form `+8801XXXXXXXXX`, each once. */
export function mobileNumbersIn(text: string): string[] {
  const found: string[] = [];
  for (const m of toLatinDigits(text.normalize('NFC')).matchAll(MOBILE)) {
    let national = m[0].replace(/\D/g, '');
    if (national.startsWith('880')) national = `0${national.slice(3)}`;
    else if (national.startsWith('88')) national = national.slice(2);
    if (national.startsWith('1')) national = `0${national}`;
    const stored = `+88${national}`;
    if (/^01[3-9]\d{8}$/.test(national) && !found.includes(stored)) found.push(stored);
  }
  return found;
}

// ── names ────────────────────────────────────────────────────────────────────────────────────────────────────────

/** The label, as a whole word ("ঃ" may follow it: "নামঃ"); not inside a mask like "[name]". */
const LABEL = `(?<![\\p{L}\\p{M}\\[])(${NAME_LABELS.map((l) => l.split(/\s+/).map(escapeRegExp).join('\\s+')).join('|')})(?!(?!ঃ)${WORD_PART})`;
const NAME = new RegExp(`${LABEL}([^,\\n\\r।;|]*)`, 'giu');
/** What may sit between a label and the name: spaces, colons (incl. the Bangla visarga), dashes, dots. */
const LEAD = /^[\s:ঃ\-–—=.]*/u;
/** "Hospital name", "হাসপাতালের নাম", "hospital er nam" — a place, not a person. */
const HOSPITAL_BEFORE = /(?:hospital|haspatal|clinic|হাসপাতাল|হসপিটাল|ক্লিনিক)\S*(?:\s+er)?\s*$/iu;
const NAME_WORDS: ReadonlySet<string> = new Set(['name', 'nam', 'naam', 'নাম']);

/** "[phone] (Rahim)", "[phone] - Rahim bhai": the contact's name right behind the number. */
const CONTACT_NAME = /\[phone\](\s*)(?:\(([^)\n]*)\)|([-–—]\s*)([^,\n\r।;|]*))/gu;

function maskNames(text: string): { text: string; count: number } {
  let count = 0;
  const contact = (input: string): string =>
    input.replace(CONTACT_NAME, (whole: string, space: string, inBrackets?: string, dash?: string, afterDash?: string) => {
      const name = inBrackets ?? afterDash ?? '';
      if (!/[\p{L}]/u.test(name)) return whole;
      count += 1;
      return inBrackets !== undefined ? `${MASK.phone}${space}(${MASK.name})` : `${MASK.phone}${space}${dash ?? ''}${MASK.name}`;
    });
  const run = (input: string): string =>
    input.replace(NAME, (whole: string, label: string, rest: string, offset: number, full: string) => {
      const lead = LEAD.exec(rest)?.[0] ?? '';
      if (NAME_WORDS.has(label.toLowerCase()) && HOSPITAL_BEFORE.test(full.slice(Math.max(0, offset - 40), offset))) {
        return label + run(rest);
      }
      if (rest.slice(lead.length).trim() === '') return whole;
      count += 1;
      return `${label}${lead}${MASK.name}`;
    });
  return { text: run(contact(text)), count };
}

// ── illnesses ────────────────────────────────────────────────────────────────────────────────────────────────────

const DIAGNOSIS = new RegExp(
  DIAGNOSIS_WORDS.map(wordPatternSource)
    .filter((source): source is string => source !== null)
    .join('|'),
  'giu',
);

function maskDiagnoses(text: string): { text: string; count: number } {
  let count = 0;
  const out = text.replace(DIAGNOSIS, () => {
    count += 1;
    return MASK.condition;
  });
  return { text: out, count };
}

// ── all rules ────────────────────────────────────────────────────────────────────────────────────────────────────

export function redact(input: string): Redacted {
  let text = input.normalize('NFC');
  const removed: Removed = { phones: 0, names: 0, diagnoses: 0, emails: 0, ids: 0 };
  const step = (result: { text: string; count: number }, kind: keyof Removed) => {
    text = result.text;
    removed[kind] += result.count;
  };
  // Emails first (they may hold digits), then numbers, then names and illnesses.
  step(maskNumbers(text, EMAIL, MASK.email), 'emails');
  step(maskNumbers(text, MOBILE, MASK.phone), 'phones');
  step(maskNumbers(text, LANDLINE, MASK.phone), 'phones');
  step(maskNumbers(text, LONG_NUMBER, MASK.id), 'ids');
  step(maskNumbers(text, GROUPED_NUMBER, MASK.id, (m) => digitCount(m) >= 10), 'ids');
  step(maskNumbers(text, PASSPORT, MASK.id), 'ids');
  step(maskNames(text), 'names');
  step(maskDiagnoses(text), 'diagnoses');
  return { text, removed };
}
