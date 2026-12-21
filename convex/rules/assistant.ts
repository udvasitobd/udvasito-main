/**
 * "Can I donate?" assistant (SCR-M08, F-604, US-D10, Q-101) — pure TypeScript, no Convex imports (CLAUDE.md rule 10).
 *
 * The answer a person reads is always an approved FAQ entry, word for word, or one of the fixed replies. AI only picks
 * the entry, so nothing it writes is ever shown. The order for a question:
 *   1. It is an FAQ question itself (typed the same; a tapped suggestion shows its entry directly) → that entry.
 *   2. It names an illness (the redaction list) → the fixed "ask a doctor or the blood bank" reply.
 *   3. Otherwise AI picks an entry, says it is about the person's own health, or finds none.
 * Without AI, step 3 is a search of the FAQ (`searchFaq`) on the person's own phone; the question never leaves it.
 */
import { redact } from './redaction';
import type { FieldError } from './validation';

/** VAL-21. */
export const QUESTION = { min: 3, max: 300 } as const;
/** SCR-M08: entries shown for a search. */
const RESULTS_MAX = 5;

export type Lang = 'en' | 'bn';
/** An entry as the reader sees it, with everything the search may match. */
export type FaqItem = { _id: string; question: string; answer: string; otherQuestion: string; tags: readonly string[] };
export type AiPick = { mode: 'faq'; index: number } | { mode: 'doctor' } | { mode: 'nomatch' };

type StoredEntry<Id> = {
  _id: Id;
  questionEn: string;
  questionBn: string;
  answerEn: string;
  answerBn: string;
  tags: string[];
};

/** A stored entry in the reader's language. */
export function faqItem<Id extends string>(entry: StoredEntry<Id>, lang: Lang) {
  const { _id, tags } = entry;
  return lang === 'bn'
    ? { _id, question: entry.questionBn, answer: entry.answerBn, otherQuestion: entry.questionEn, tags }
    : { _id, question: entry.questionEn, answer: entry.answerEn, otherQuestion: entry.questionBn, tags };
}

export function checkQuestion(input: string): { ok: true; value: string } | { ok: false; error: FieldError } {
  const value = input.normalize('NFC').trim().replace(/\s+/g, ' ');
  const length = [...value].length;
  if (length < QUESTION.min || length > QUESTION.max) {
    return { ok: false, error: { field: 'question', messageKey: 'validation.VAL-21.invalid' } };
  }
  return { ok: true, value };
}

/** Words only, lower case: "Who can give blood?" and "who can give blood" are the same question. */
export function plainWords(text: string): string[] {
  return (
    text
      .normalize('NFC')
      .toLowerCase()
      .match(/[\p{L}\p{M}\p{N}]+/gu) ?? []
  );
}

/** Step 1: the entry with exactly this question, in either language. */
export function sameQuestion<T extends FaqItem>(question: string, entries: readonly T[]): T | null {
  const asked = plainWords(question).join(' ');
  if (asked === '') return null;
  return entries.find((e) => [e.question, e.otherQuestion].some((q) => plainWords(q).join(' ') === asked)) ?? null;
}

/** Step 2, and the text for step 3: what may leave the server, and whether the question names an illness. */
export function readQuestion(question: string): { redacted: string; namesIllness: boolean } {
  const { text, removed } = redact(question);
  return { redacted: text, namesIllness: removed.diagnoses > 0 };
}

/** The FAQ as the AI reads it: a number per entry (ids are never sent), in the reader's language. */
export function faqForAi(entries: readonly FaqItem[]): string {
  return entries.map((e, i) => `${i + 1}. ${e.question}\n${e.answer}`).join('\n\n');
}

/** The AI's reply, checked; null when it can't be used (not the JSON asked for, or an entry that doesn't exist). */
export function readPick(json: string, entryCount: number): AiPick | null {
  let reply: unknown;
  try {
    reply = JSON.parse(json);
  } catch {
    return null;
  }
  if (typeof reply !== 'object' || reply === null) return null;
  const { mode, entry } = reply as { mode?: unknown; entry?: unknown };
  if (mode === 'doctor' || mode === 'nomatch') return { mode };
  if (mode !== 'faq' || !Number.isInteger(entry)) return null;
  const index = (entry as number) - 1;
  return index >= 0 && index < entryCount ? { mode: 'faq', index } : null;
}

/** Small words that say nothing about the subject of a question. */
const STOP_WORDS: ReadonlySet<string> = new Set(
  (
    'a an the i my me you your we our is am are be do does did can could may should would will what who when where ' +
    'why how which if in on at of for from to with and or it this that any some have has had get give giving blood ' +
    'donate donating ' +
    'আমি আমার আমাকে আপনি আপনার কি কী কে কারা কখন কোথায় কেন কীভাবে কিভাবে কোন এই এটা সেটা ও এবং বা না করব করতে ' +
    'যাবে যায় পারি পারব পারেন হয় হলে থাকলে আছে রক্ত রক্তের দিতে দেওয়া দেওয়ার দিলে ' +
    'ami amar ki ke kobe keno kivabe rokto dite pari parbo jabe'
  )
    .normalize('NFC')
    .split(/\s+/),
);

/** A word matches another when one starts with the other (plural and Bangla endings: ট্যাটু / ট্যাটুর); 3+ letters. */
function wordsMatch(a: string, b: string): boolean {
  if (a === b) return true;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  return [...short].length >= 3 && long.startsWith(short);
}

/**
 * FAQ search without AI: entries whose question, tags or answer hold the words asked, best first, at most five. A
 * question with only small words matches nothing.
 */
export function searchFaq<T extends FaqItem>(question: string, entries: readonly T[]): T[] {
  const asked = [...new Set(plainWords(question))].filter((word) => !STOP_WORDS.has(word));
  if (asked.length === 0) return [];
  const hits = (words: readonly string[], word: string) => words.some((w) => wordsMatch(w, word));
  return entries
    .map((entry, index) => {
      const inQuestion = plainWords(`${entry.question} ${entry.otherQuestion}`);
      const inTags = plainWords(entry.tags.join(' '));
      const inAnswer = plainWords(entry.answer);
      let score = 0;
      for (const word of asked) {
        if (hits(inQuestion, word)) score += 3;
        else if (hits(inTags, word)) score += 2;
        else if (hits(inAnswer, word)) score += 1;
      }
      return { entry, index, score };
    })
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, RESULTS_MAX)
    .map((row) => row.entry);
}

/** The whole answer without AI (the switch off, the free limit used up, the AI not answering). */
export function answerWithoutAi<T extends FaqItem>(
  question: string,
  entries: readonly T[],
): { mode: 'faq'; entry: T } | { mode: 'doctor' } | { mode: 'results'; entries: T[] } | { mode: 'nomatch' } {
  const same = sameQuestion(question, entries);
  if (same) return { mode: 'faq', entry: same };
  if (readQuestion(question).namesIllness) return { mode: 'doctor' };
  const found = searchFaq(question, entries);
  return found.length > 0 ? { mode: 'results', entries: found } : { mode: 'nomatch' };
}
