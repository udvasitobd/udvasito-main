import { describe, expect, it } from 'vitest';

import { bagsText, cardLines, previewText, shareLink, shareText, shortLink } from './shareText';
import type { PublicFacts } from './sharedLinks';

/** 28 Nov 2026, 4:00 PM in Dhaka. */
const NEEDED_BY = Date.UTC(2026, 10, 28, 10, 0);

const facts = (overrides: Partial<PublicFacts> = {}): PublicFacts => ({
  slug: 'abc123',
  bloodGroup: 'B+',
  component: 'whole_blood',
  isDengue: false,
  unitsNeeded: 2,
  unitsConfirmed: 0,
  hospitalName: { en: 'Chittagong Medical College Hospital', bn: 'চট্টগ্রাম মেডিকেল কলেজ হাসপাতাল' },
  areaName: { en: 'Panchlaish', bn: 'পাঁচলাইশ' },
  districtName: { en: 'Chattogram', bn: 'চট্টগ্রাম' },
  neededBy: NEEDED_BY,
  status: 'live',
  lang: 'en',
  practice: false,
  volunteerPosted: false,
  ...overrides,
});

const LINK = 'https://udvasito.com/r/abc123';

describe('shared request words (SCR-M05, Q-077)', () => {
  it('makes the link from the site origin only, and prints it without the scheme', () => {
    expect(shareLink('https://staging.udvasito.com/some/path?x=1', 'abc123')).toBe(
      'https://staging.udvasito.com/r/abc123',
    );
    expect(shortLink(LINK)).toBe('udvasito.com/r/abc123');
    expect(shortLink('http://localhost:8081/r/x')).toBe('localhost:8081/r/x');
  });

  it('fills share.template in English with the bags still needed, the hospital and its thana', () => {
    expect(shareText(facts({ unitsNeeded: 3, unitsConfirmed: 1 }), LINK, 'en')).toBe(
      'URGENT: 2 bag B+ Whole blood needed at Chittagong Medical College Hospital, Panchlaish by 28 Nov 2026, 4:00 PM. ' +
        'If you can donate, tap: https://udvasito.com/r/abc123',
    );
  });

  it('fills share.template in Bangla with Bangla digits', () => {
    const text = shareText(facts(), LINK, 'bn');
    expect(text).toContain('জরুরি: চট্টগ্রাম মেডিকেল কলেজ হাসপাতাল, পাঁচলাইশ-এ');
    expect(text).toContain('২ ব্যাগ B+ সম্পূর্ণ রক্ত প্রয়োজন');
    expect(text).toContain('২৮');
    expect(text).not.toMatch(/[0-9]{2} /);
    expect(text.endsWith('https://udvasito.com/r/abc123')).toBe(true);
  });

  it('asks for at least one bag, even when every bag is promised', () => {
    expect(shareText(facts({ unitsNeeded: 2, unitsConfirmed: 2 }), LINK, 'en')).toMatch(/^URGENT: 1 bag /);
    expect(previewText(facts({ unitsNeeded: 1, unitsConfirmed: 3 }), 'en').description).toMatch(/^1 bag · /);
  });

  it('leaves the group out for "Not sure" and keeps single spaces', () => {
    const text = shareText(facts({ bloodGroup: 'not_sure' }), LINK, 'en');
    expect(text).toMatch(/^URGENT: 2 bag Whole blood needed at /);
    expect(text).not.toMatch(/ {2}/);
    expect(previewText(facts({ bloodGroup: 'not_sure' }), 'en').title).toBe(
      'Whole blood needed · Chittagong Medical College Hospital',
    );
    expect(cardLines(facts({ bloodGroup: 'not_sure' }), LINK, 'en').headline).toBe('Whole blood');
  });

  it('writes "Any group" for a replacement-donor request and platelets by name', () => {
    expect(previewText(facts({ bloodGroup: 'any', component: 'platelets' }), 'en').title).toBe(
      'Any group (replacement donor) Platelets needed · Chittagong Medical College Hospital',
    );
  });

  it('without a hospital uses the thana as the place and the district as the area', () => {
    const noHospital = facts({ hospitalName: null });
    expect(shareText(noHospital, LINK, 'en')).toContain('needed at Panchlaish, Chattogram by ');
    expect(previewText(noHospital, 'en')).toEqual({
      title: 'B+ Whole blood needed · Panchlaish',
      description: '2 bags · Chattogram · Needed by 28 Nov 2026, 4:00 PM',
    });
    expect(cardLines(noHospital, LINK, 'bn')).toMatchObject({ place: 'পাঁচলাইশ', area: 'চট্টগ্রাম' });
  });

  it('falls back to the English name when a Bangla name is missing', () => {
    const text = shareText(facts({ areaName: { en: 'Panchlaish', bn: '' } }), LINK, 'bn');
    expect(text).toContain('চট্টগ্রাম মেডিকেল কলেজ হাসপাতাল, Panchlaish-এ');
  });

  it('describes the link preview: bags · area · needed by — or all bags arranged, or "no longer active"', () => {
    expect(previewText(facts(), 'en')).toEqual({
      title: 'B+ Whole blood needed · Chittagong Medical College Hospital',
      description: '2 bags · Panchlaish · Needed by 28 Nov 2026, 4:00 PM',
    });
    const bangla = previewText(facts(), 'bn');
    expect(bangla.title).toBe('B+ সম্পূর্ণ রক্ত প্রয়োজন · চট্টগ্রাম মেডিকেল কলেজ হাসপাতাল');
    expect(bangla.description).toMatch(/^২ ব্যাগ · পাঁচলাইশ · /);
    expect(previewText(facts({ status: 'closed' }), 'en').description).toBe(
      'This request is no longer active. Thank you for caring.',
    );
    // Covered: nothing to ask for — never "1 bag".
    expect(previewText(facts({ status: 'covered' }), 'en').description).toBe('All bags arranged');
    expect(previewText(facts({ status: 'covered' }), 'bn').description).toBe('সব ব্যাগের ব্যবস্থা হয়েছে');
  });

  it('gives the card its lines, top to bottom', () => {
    expect(cardLines(facts(), LINK, 'en')).toEqual({
      headline: 'B+ Whole blood',
      bags: '2 bags',
      place: 'Chittagong Medical College Hospital',
      area: 'Panchlaish',
      neededBy: 'Needed by 28 Nov 2026, 4:00 PM',
      link: 'udvasito.com/r/abc123',
    });
  });

  it('marks a practice request as practice in the text and on the card', () => {
    const practice = facts({ practice: true });
    expect(shareText(practice, LINK, 'en')).toMatch(/^PRACTICE · URGENT: 2 bag B\+ /);
    expect(shareText(practice, LINK, 'bn')).toMatch(/^অনুশীলন · জরুরি: /);
    expect(cardLines(practice, LINK, 'en').headline).toBe('PRACTICE · B+ Whole blood');
    expect(shareText(facts(), LINK, 'en')).not.toContain('PRACTICE');
  });

  it('writes bags in the reader’s digits', () => {
    expect(bagsText(1, 'en')).toBe('1 bag');
    expect(bagsText(3, 'en')).toBe('3 bags');
    expect(bagsText(12, 'bn')).toBe('১২ ব্যাগ');
  });
});
