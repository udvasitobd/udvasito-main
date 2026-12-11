/**
 * The learn and dengue pages (SCR-P03/P04, Q-099): the review gate, and the committed texts themselves — both languages
 * say the same things, and ages, weight and intervals are the app's own settings.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { defaultSettings } from '../../convex/rules/settings';
import { LEARN_IDS, learnAllowed, learnId, type ContentDoc, type Inline } from '../../src/lib/content';
import { toBanglaDigits } from '../../src/lib/dates';
import { learnProblems, learnReviewed, markdownToDoc } from './content';

const all = (meta?: ContentDoc['meta']) =>
  Object.fromEntries(LEARN_IDS.map((id) => [id, { title: 'T', blocks: [], ...(meta ? { meta } : {}) } as ContentDoc]));

describe('the review gate', () => {
  it('drafts build, but do not count as reviewed', () => {
    expect(learnProblems({})).toEqual([]);
    expect(learnProblems(all())).toEqual([]);
    expect(learnReviewed(all())).toBe(false);
    expect(learnReviewed({})).toBe(false);
  });

  it('counts as reviewed only when all four name the reviewer and the day', () => {
    const good = { reviewedBy: 'A doctor', effective: '2026-12-15' };
    expect(learnReviewed(all(good))).toBe(true);
    expect(learnReviewed(all({ reviewedBy: 'A doctor' }))).toBe(false);
    expect(learnProblems(all({ reviewedBy: 'A doctor', effective: 'today' }))).toHaveLength(4);
    const oneDraft = { ...all(good), 'bn/dengue': { title: 'T', blocks: [] } as ContentDoc };
    expect(learnReviewed(oneDraft)).toBe(false);
    expect(learnProblems(oneDraft)).toEqual(['learn pages: reviewedBy must be in all four files or in none']);
    const { 'bn/dengue': _missing, ...three } = all(good);
    expect(learnProblems(three)).toEqual(['bn/dengue.md is missing — the learn pages ship together']);
  });

  it('production never shows unreviewed pages, whatever the switch says', () => {
    expect(learnAllowed(true, false, true)).toBe(false);
    expect(learnAllowed(undefined, false, true)).toBe(false);
    expect(learnAllowed(true, true, true)).toBe(true);
    expect(learnAllowed(false, true, true)).toBe(false);
    expect(learnAllowed(true, false, false)).toBe(true);
    expect(learnAllowed(false, false, false)).toBe(false);
    expect(learnAllowed(undefined, true, false)).toBeUndefined();
  });
});

describe('the pages', () => {
  const doc = (id: string) =>
    markdownToDoc(readFileSync(join(process.cwd(), 'src', 'content', `${id}.md`), 'utf8'), id);
  const words = (nodes: Inline[]): string => nodes.map((n) => (n.t === 'text' ? n.v : words(n.c))).join('');
  const textOf = (d: ContentDoc) =>
    d.blocks.map((b) => (b.t === 'list' ? b.items.map(words).join('\n') : words(b.c))).join('\n');

  it('have the same sections, paragraphs and list points in both languages', () => {
    const shape = (d: ContentDoc) =>
      d.blocks.map((b) => (b.t === 'list' ? `list ${b.items.length}` : b.t === 'heading' ? `h${b.level}` : 'p'));
    for (const page of ['learn', 'dengue'] as const)
      expect(shape(doc(learnId(page, 'bn'))), page).toEqual(shape(doc(learnId(page, 'en'))));
  });

  it('give the ages, the weight and the intervals of the matching rules', () => {
    const s = defaultSettings();
    const basics = [s.minAge, s.maxDonorAge, s.minWeightKg];
    const facts = {
      learn: [...basics, s.intervalWholeMaleDays, s.intervalWholeOtherDays],
      dengue: [...basics, s.intervalPlateletDays],
    };
    for (const page of ['learn', 'dengue'] as const)
      for (const n of facts[page]) {
        expect(textOf(doc(learnId(page, 'en'))), `${page} ${n}`).toContain(String(n));
        expect(textOf(doc(learnId(page, 'bn'))), `${page} ${n}`).toContain(toBanglaDigits(String(n)));
      }
  });

  it('the dengue page sends people to their doctor, and the learn page says what UDVASITO is not', () => {
    expect(textOf(doc('en/dengue'))).toContain('Always follow the doctor');
    expect(textOf(doc('bn/dengue'))).toContain('চিকিৎসক');
    expect(textOf(doc('en/learn'))).toContain('not a blood bank or a medical service');
    expect(textOf(doc('bn/learn'))).toContain('ব্লাড ব্যাংক বা চিকিৎসা সেবা নয়');
  });
});
