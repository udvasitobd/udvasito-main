/** SCR-M08's rules (Q-101), tried on the project's own FAQ file. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { faqEntries } from '../../scripts/lib/faq';
import {
  answerWithoutAi,
  checkQuestion,
  faqForAi,
  faqItem,
  plainWords,
  readPick,
  readQuestion,
  sameQuestion,
  searchFaq,
} from './assistant';

const stored = faqEntries(readFileSync(join(process.cwd(), 'data', 'faq.csv'), 'utf8')).map((entry, i) => ({
  _id: `id-${i}`,
  ...entry,
}));
const en = stored.map((e) => faqItem(e, 'en'));
const bn = stored.map((e) => faqItem(e, 'bn'));
const TATTOO = 'Can I give blood after a tattoo or a piercing?';

describe('VAL-21', () => {
  it('takes 3 to 300 characters, trimmed, in any script', () => {
    expect(checkQuestion('  Who   can give blood? ')).toEqual({ ok: true, value: 'Who can give blood?' });
    expect(checkQuestion('রক্ত')).toMatchObject({ ok: true });
    for (const bad of ['', '  ', 'ab', 'x'.repeat(301)])
      expect(checkQuestion(bad)).toEqual({
        ok: false,
        error: { field: 'question', messageKey: 'validation.VAL-21.invalid' },
      });
    expect(checkQuestion('x'.repeat(300)).ok).toBe(true);
  });
});

describe('an entry in the reader’s language', () => {
  it('has the question and answer in that language, and the other question for the search', () => {
    const entry = stored[0]!;
    expect(en[0]).toEqual({
      _id: 'id-0',
      question: entry.questionEn,
      answer: entry.answerEn,
      otherQuestion: entry.questionBn,
      tags: entry.tags,
    });
    expect(bn[0]).toMatchObject({
      question: entry.questionBn,
      answer: entry.answerBn,
      otherQuestion: entry.questionEn,
    });
  });
});

describe('an FAQ question asked as it is written', () => {
  it('finds its entry in both languages, whatever the punctuation and case', () => {
    for (const entry of stored) {
      expect(sameQuestion(entry.questionEn.toUpperCase().replace(/[?.]/g, ''), en)?._id).toBe(entry._id);
      expect(sameQuestion(`${entry.questionBn} `, en)?._id).toBe(entry._id);
    }
  });

  it('is not found for other words or for punctuation only', () => {
    expect(sameQuestion('Can I give blood tomorrow?', en)).toBeNull();
    expect(sameQuestion('???', en)).toBeNull();
    expect(plainWords('???')).toEqual([]);
  });
});

describe('what may leave the server', () => {
  it('an illness is named: the fixed reply, and its name is gone from the text', () => {
    for (const question of [
      'I have hepatitis B, can I donate?',
      'আমার থ্যালাসেমিয়া আছে, আমি কি রক্ত দিতে পারব?',
      'amar diabetes ache, rokto dite parbo?',
    ]) {
      const { redacted, namesIllness } = readQuestion(question);
      expect(namesIllness, question).toBe(true);
      expect(redacted).toContain('[condition]');
    }
  });

  it('dengue and everyday questions go on, with names and numbers removed', () => {
    expect(readQuestion('Does dengue always need platelets?')).toEqual({
      redacted: 'Does dengue always need platelets?',
      namesIllness: false,
    });
    // After "patient" code can't tell a name from a verb, so all of it goes; the phone's own search still reads it.
    expect(readQuestion('Does a dengue patient need platelets?').redacted).toBe('Does a dengue patient [name]');
    const { redacted, namesIllness } = readQuestion(
      'My name is Rahim Uddin, 01712345678. Can I give blood twice a year?',
    );
    expect(namesIllness).toBe(false);
    expect(redacted).not.toMatch(/Rahim|0171/);
  });
});

describe('the AI only picks', () => {
  it('reads the FAQ as numbered entries in one language, without ids', () => {
    expect(faqForAi(bn.slice(0, 2))).toBe(
      `1. ${bn[0]!.question}\n${bn[0]!.answer}\n\n2. ${bn[1]!.question}\n${bn[1]!.answer}`,
    );
    expect(faqForAi(en)).toContain(`\n\n38. ${en[37]!.question}\n`);
    expect(faqForAi(en)).not.toContain('id-');
  });

  it('takes a number of the list, "doctor" or "nomatch", and nothing else', () => {
    expect(readPick('{"mode":"faq","entry":3}', 38)).toEqual({ mode: 'faq', index: 2 });
    expect(readPick('{"mode":"doctor","entry":null}', 38)).toEqual({ mode: 'doctor' });
    expect(readPick('{"mode":"nomatch"}', 38)).toEqual({ mode: 'nomatch' });
    for (const bad of [
      'not json',
      'null',
      '"faq"',
      '{"mode":"faq"}',
      '{"mode":"faq","entry":0}',
      '{"mode":"faq","entry":39}',
      '{"mode":"faq","entry":1.5}',
      '{"mode":"faq","entry":"3"}',
      '{"mode":"answer","entry":1}',
    ])
      expect(readPick(bad, 38), bad).toBeNull();
  });
});

describe('the FAQ search (no AI)', () => {
  it('finds the right entry for everyday wording', () => {
    const first = (question: string, entries = en) => searchFaq(question, entries)[0]?.question;
    expect(first('tattoo')).toBe(TATTOO);
    expect(first('I got a tattoo last month')).toBe(TATTOO);
    expect(first('does it hurt')).toBe('Does giving blood hurt?');
    expect(first('ট্যাটুর পর', bn)).toBe('ট্যাটু বা কান-নাক ফোঁড়ানোর পর কি রক্ত দেওয়া যায়?');
    expect(first('রোজা', bn)).toBe('রোজা রেখে কি রক্ত দেওয়া যায়?');
    // English words find Bangla entries too (tags and the other language's question).
    expect(first('ramadan', bn)).toBe('রোজা রেখে কি রক্ত দেওয়া যায়?');
  });

  it('gives at most five entries, and none for small words or nonsense', () => {
    expect(searchFaq('platelets dengue group phone donor', en)).toHaveLength(5);
    expect(searchFaq('can I', en)).toEqual([]);
    expect(searchFaq('আমি কি রক্ত দিতে পারি', bn)).toEqual([]);
    expect(searchFaq('xylophone', en)).toEqual([]);
  });
});

describe('the whole answer without AI', () => {
  it('an FAQ question, an illness, a search, or nothing', () => {
    // This FAQ question names illnesses itself: asked as written it gets its answer, not the fixed reply.
    const illness = 'I have diabetes, high blood pressure or another long illness. Can I give blood?';
    expect(answerWithoutAi(illness, en)).toMatchObject({ mode: 'faq', entry: { question: illness } });
    expect(answerWithoutAi('I have diabetes', en)).toEqual({ mode: 'doctor' });
    expect(answerWithoutAi('got a tattoo', en)).toMatchObject({ mode: 'results', entries: [{ question: TATTOO }] });
    expect(answerWithoutAi('xylophone', en)).toEqual({ mode: 'nomatch' });
    expect(answerWithoutAi('tattoo', [])).toEqual({ mode: 'nomatch' });
  });
});
