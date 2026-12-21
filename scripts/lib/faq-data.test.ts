/**
 * Checks the committed FAQ file data/faq.csv itself (DEP-03, roadmap §5.3): every row fits the FAQ editor's rules, the
 * numbers are the app's own settings and the buttons it names exist — a wrong interval in an answer would mislead a
 * donor.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { checkFaqFields, readyToApprove } from '../../convex/rules/faq';
import { defaultSettings } from '../../convex/rules/settings';
import { toBanglaDigits } from '../../src/lib/dates';
import { parseCsv } from './csv';
import { faqEntries } from './faq';

const read = (...path: string[]) => readFileSync(join(process.cwd(), ...path), 'utf8');
const COLUMNS = ['questionEn', 'questionBn', 'answerEn', 'answerBn', 'tags', 'reviewedBy', 'reviewedOn'];
const rows = parseCsv(read('data', 'faq.csv'), COLUMNS).records.map((record) => record.values);
const field = (row: (typeof rows)[number], name: string) => row[name] ?? '';
const entryOf = (row: (typeof rows)[number]) => ({
  questionEn: field(row, 'questionEn'),
  questionBn: field(row, 'questionBn'),
  answerEn: field(row, 'answerEn'),
  answerBn: field(row, 'answerBn'),
});
const answerTo = (question: string) => {
  const row = rows.find((r) => r.questionEn === question);
  if (!row) throw new Error(`No FAQ entry "${question}"`);
  return entryOf(row);
};

describe('data/faq.csv', () => {
  it('has at least 30 complete entries that fit the editor (VAL-24, VAL-36, VAL-37), each question once', () => {
    expect(rows.length).toBeGreaterThanOrEqual(30);
    for (const row of rows) {
      const entry = entryOf(row);
      const check = checkFaqFields({ ...entry, tags: field(row, 'tags').split(';').join(',') });
      expect(check.ok, entry.questionEn).toBe(true);
      expect(readyToApprove(entry), entry.questionEn).toBe(true);
      expect(field(row, 'tags'), entry.questionEn).not.toBe('');
    }
    for (const name of ['questionEn', 'questionBn'])
      expect(new Set(rows.map((row) => field(row, name))).size, name).toBe(rows.length);
  });

  it('names a reviewer and a day together, or neither (a row without a reviewer is a draft)', () => {
    for (const row of rows) {
      const [by, on] = [field(row, 'reviewedBy'), field(row, 'reviewedOn')];
      expect(by === '', field(row, 'questionEn')).toBe(on === '');
      if (on) expect(on).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it('gives the same ages, weight and intervals as the matching rules', () => {
    const s = defaultSettings();
    const facts: [string, number[]][] = [
      ['Who can give blood?', [s.minAge, s.maxDonorAge, s.minWeightKg]],
      ['How often can I give whole blood?', [s.intervalWholeMaleDays, s.intervalWholeOtherDays]],
      ['How often can I give platelets?', [s.intervalPlateletDays, s.intervalWholeMaleDays, s.intervalWholeOtherDays]],
    ];
    for (const [question, numbers] of facts) {
      const { answerEn, answerBn } = answerTo(question);
      for (const n of numbers) {
        expect(answerEn, question).toContain(String(n));
        expect(answerBn, question).toContain(toBanglaDigits(String(n)));
      }
    }
  });

  it('names only buttons and choices the app has, in both languages', () => {
    for (const language of ['en', 'bn'] as const) {
      const labels = new Set(
        Object.values(JSON.parse(read('src', 'i18n', `${language}.json`)) as Record<string, string>),
      );
      for (const row of rows) {
        const entry = entryOf(row);
        const text = language === 'en' ? entry.questionEn + entry.answerEn : entry.questionBn + entry.answerBn;
        for (const [, label = ''] of text.matchAll(/“([^”]+)”/g))
          if (!['Any group', 'যেকোনো গ্রুপ'].includes(label)) expect(labels, `${language}: ${label}`).toContain(label);
      }
    }
  });

  it('is the copy the FAQ page loads from (npm run content:build)', () => {
    expect(JSON.parse(read('src', 'content', 'generated', 'faq.json'))).toEqual(faqEntries(read('data', 'faq.csv')));
  });

  it('holds no phone number', () => {
    expect(read('data', 'faq.csv')).not.toMatch(/01[3-9]\d{8}|০১[৩-৯]/);
  });
});
