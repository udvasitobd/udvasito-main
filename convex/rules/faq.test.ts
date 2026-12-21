import { describe, expect, it } from 'vitest';

import { checkFaqFields, faqChanged, notYetAdded, readyToApprove, splitTags, type FaqInput } from './faq';

const entry: FaqInput = {
  questionEn: '  How often can I donate whole blood? ',
  questionBn: 'কতদিন পর পর পূর্ণ রক্ত দেওয়া যায়?',
  answerEn: 'Men every 3 months, women every 4 months.',
  answerBn: 'পুরুষেরা ৩ মাস, নারীরা ৪ মাস পর পর।',
  tags: 'Interval, eligibility ,interval, , সময়',
};

const errorsOf = (changes: Partial<FaqInput>) => {
  const result = checkFaqFields({ ...entry, ...changes });
  return result.ok ? [] : result.errors.map((e) => `${e.field} ${e.messageKey}`);
};

describe('splitTags (VAL-37)', () => {
  it('splits on commas (Latin or Arabic), tidies, lowercases and keeps each tag once', () => {
    expect(splitTags('Interval, eligibility ,interval, , সময়')).toEqual(['interval', 'eligibility', 'সময়']);
    expect(splitTags('after  donation، Dengue')).toEqual(['after donation', 'dengue']);
    expect(splitTags('  ')).toEqual([]);
  });
});

describe('checkFaqFields (SCR-A12, VAL-36, VAL-37, Q-090)', () => {
  it('stores trimmed texts and the tags', () => {
    expect(checkFaqFields(entry)).toEqual({
      ok: true,
      value: {
        questionEn: 'How often can I donate whole blood?',
        questionBn: 'কতদিন পর পর পূর্ণ রক্ত দেওয়া যায়?',
        answerEn: 'Men every 3 months, women every 4 months.',
        answerBn: 'পুরুষেরা ৩ মাস, নারীরা ৪ মাস পর পর।',
        tags: ['interval', 'eligibility', 'সময়'],
      },
    });
  });

  it('VAL-36: a draft may hold one language, but needs a question in one', () => {
    expect(errorsOf({ questionBn: '', answerBn: '', answerEn: '' })).toEqual([]);
    expect(errorsOf({ questionEn: '', answerEn: '' })).toEqual([]);
    expect(errorsOf({ questionEn: ' ', questionBn: '' })).toEqual(['questionEn validation.VAL-36.empty']);
  });

  it('VAL-36: questions up to 200 and answers up to 1,000 characters', () => {
    expect(errorsOf({ questionEn: 'q'.repeat(200), answerBn: 'a'.repeat(1000) })).toEqual([]);
    expect(errorsOf({ questionBn: 'q'.repeat(201) })).toEqual(['questionBn validation.VAL-36.question']);
    expect(errorsOf({ questionEn: 'q'.repeat(201) })).toEqual(['questionEn validation.VAL-36.question']);
    expect(errorsOf({ answerEn: 'a'.repeat(1001) })).toEqual(['answerEn validation.VAL-36.answer']);
    expect(errorsOf({ answerBn: 'a'.repeat(1001) })).toEqual(['answerBn validation.VAL-36.answer']);
  });

  it('VAL-37: up to 10 tags of at most 30 characters; every error at once', () => {
    const tags = (n: number) => Array.from({ length: n }, (_, i) => `tag${i}`).join(',');
    expect(errorsOf({ tags: tags(10) })).toEqual([]);
    expect(errorsOf({ tags: tags(11) })).toEqual(['tags validation.VAL-37.invalid']);
    expect(errorsOf({ tags: 't'.repeat(31) })).toEqual(['tags validation.VAL-37.invalid']);
    expect(errorsOf({ questionEn: '', questionBn: '', answerEn: 'a'.repeat(1001), tags: tags(11) })).toEqual([
      'questionEn validation.VAL-36.empty',
      'answerEn validation.VAL-36.answer',
      'tags validation.VAL-37.invalid',
    ]);
  });
});

describe('readyToApprove (VAL-24)', () => {
  it('needs the question and the answer in both languages', () => {
    const full = { questionEn: 'Q', questionBn: 'প্র', answerEn: 'A', answerBn: 'উ' };
    expect(readyToApprove(full)).toBe(true);
    for (const field of ['questionEn', 'questionBn', 'answerEn', 'answerBn'] as const)
      expect(readyToApprove({ ...full, [field]: '  ' }), field).toBe(false);
  });
});

describe('notYetAdded', () => {
  it('leaves out an entry while either of its questions is in the list', () => {
    const prepared = [
      { questionEn: 'One?', questionBn: 'এক?' },
      { questionEn: 'Two?', questionBn: 'দুই?' },
      { questionEn: 'Three?', questionBn: 'তিন?' },
    ];
    expect(notYetAdded(prepared, [])).toEqual(prepared);
    const list = [
      { questionEn: 'One?', questionBn: 'এক নম্বর?' },
      { questionEn: 'The second?', questionBn: 'দুই?' },
    ];
    expect(notYetAdded(prepared, list)).toEqual([prepared[2]]);
  });
});

describe('faqChanged', () => {
  it('sees a change in any text or in the tags, and nothing else', () => {
    const before = { questionEn: 'Q', questionBn: 'প্র', answerEn: 'A', answerBn: 'উ', tags: ['a', 'b'] };
    expect(faqChanged(before, { ...before, tags: ['a', 'b'] })).toBe(false);
    expect(faqChanged(before, { ...before, tags: ['b', 'a'] })).toBe(true);
    for (const field of ['questionEn', 'questionBn', 'answerEn', 'answerBn'] as const)
      expect(faqChanged(before, { ...before, [field]: 'new' }), field).toBe(true);
  });
});
