/**
 * FAQ entry rules (SCR-A12, F-907, Q-090) — pure TypeScript, no Convex imports (CLAUDE.md rule 10).
 * VAL-36: a question in at least one language, question ≤ 200, answer ≤ 1,000 characters. VAL-37: up to 10 tags of
 * at most 30 characters, separated by commas. VAL-24: all four texts before approval.
 */
import type { FieldError } from './validation';

export const FAQ_QUESTION_MAX = 200;
export const FAQ_ANSWER_MAX = 1000;
export const FAQ_TAGS = { max: 10, maxLength: 30 } as const;

/** The editor as typed. */
export type FaqInput = { questionEn: string; questionBn: string; answerEn: string; answerBn: string; tags: string };

/** The entry as stored. */
export type FaqFields = { questionEn: string; questionBn: string; answerEn: string; answerBn: string; tags: string[] };

/** Splits the tags on commas (Latin or Arabic); trims, lowercases, drops empties and repeats, keeps order. */
export function splitTags(text: string): string[] {
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const part of text.split(/[,،]/)) {
    const tag = part.trim().replace(/\s+/g, ' ').toLowerCase();
    if (tag === '' || seen.has(tag)) continue;
    seen.add(tag);
    tags.push(tag);
  }
  return tags;
}

/** VAL-36 and VAL-37 for SCR-A12's editor: every field's error at once, or the values to store. */
export function checkFaqFields(input: FaqInput): { ok: true; value: FaqFields } | { ok: false; errors: FieldError[] } {
  const errors: FieldError[] = [];
  const value: FaqFields = {
    questionEn: input.questionEn.trim(),
    questionBn: input.questionBn.trim(),
    answerEn: input.answerEn.trim(),
    answerBn: input.answerBn.trim(),
    tags: splitTags(input.tags),
  };
  if (value.questionEn === '' && value.questionBn === '') {
    errors.push({ field: 'questionEn', messageKey: 'validation.VAL-36.empty' });
  }
  for (const field of ['questionEn', 'questionBn'] as const) {
    if (value[field].length > FAQ_QUESTION_MAX) errors.push({ field, messageKey: 'validation.VAL-36.question' });
  }
  for (const field of ['answerEn', 'answerBn'] as const) {
    if (value[field].length > FAQ_ANSWER_MAX) errors.push({ field, messageKey: 'validation.VAL-36.answer' });
  }
  if (value.tags.length > FAQ_TAGS.max || value.tags.some((tag) => tag.length > FAQ_TAGS.maxLength)) {
    errors.push({ field: 'tags', messageKey: 'validation.VAL-37.invalid' });
  }
  return errors.length > 0 ? { ok: false, errors } : { ok: true, value };
}

/** VAL-24: an entry is approved only with the question and the answer in both languages. */
export function readyToApprove(entry: Omit<FaqFields, 'tags'>): boolean {
  return [entry.questionEn, entry.questionBn, entry.answerEn, entry.answerBn].every((text) => text.trim() !== '');
}

/**
 * The prepared entries (`data/faq.csv`) the list doesn't have yet. One that is there counts as the same entry while
 * either of its questions is unchanged, so loading again never repeats an entry somebody has edited.
 */
export function notYetAdded<T extends Pick<FaqFields, 'questionEn' | 'questionBn'>>(
  prepared: readonly T[],
  existing: readonly Pick<FaqFields, 'questionEn' | 'questionBn'>[],
): T[] {
  const en = new Set(existing.map((entry) => entry.questionEn));
  const bn = new Set(existing.map((entry) => entry.questionBn));
  return prepared.filter((entry) => !en.has(entry.questionEn) && !bn.has(entry.questionBn));
}

/** Whether saving `next` over `before` changes anything (an edit that changes nothing writes nothing). */
export function faqChanged(before: FaqFields, next: FaqFields): boolean {
  return (
    before.questionEn !== next.questionEn ||
    before.questionBn !== next.questionBn ||
    before.answerEn !== next.answerEn ||
    before.answerBn !== next.answerBn ||
    before.tags.join('\n') !== next.tags.join('\n')
  );
}
