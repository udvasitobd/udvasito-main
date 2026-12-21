import { describe, expect, it } from 'vitest';

import { parseIntake } from './intakeParser';
import {
  afterWrongPin,
  comparePracticeIds,
  inBangladesh,
  nextPracticeId,
  parsePracticeSignIn,
  PIN_LOCK_MS,
  pinFromRandom,
  pinLocked,
  PRACTICE_HOSPITAL,
  practiceEmail,
  practiceIdFromEmail,
} from './practice';

describe('a judge says the practice hospital in a request (PRD §2.3, Q-100)', () => {
  const refData = { hospitals: [{ _id: 'practice', ...PRACTICE_HOSPITAL }], districts: [], upazilas: [] };
  it.each([
    'উদ্ভাসিত অনুশীলন হাসপাতালে এখনই এক ব্যাগ বি পজিটিভ রক্ত লাগবে',
    'অনুশীলন হাসপাতালে এখনই এক ব্যাগ বি পজিটিভ রক্ত দরকার',
    'এখনই প্র্যাকটিস হাসপাতালে বি পজিটিভ রক্ত লাগবে এক ব্যাগ',
    'We need one bag of B positive blood right now at the practice hospital',
  ])('%s → every field is filled without AI', (sentence) => {
    const result = parseIntake(sentence, refData, Date.UTC(2026, 11, 12, 5));
    expect(result.fields).toMatchObject({
      bloodGroup: 'B+',
      units: 1,
      neededBy: { mode: 'now' },
      hospitalId: 'practice',
    });
    expect(result.missing).toEqual([]);
  });
});

describe('practice sign-in address (D-R4)', () => {
  it('turns a Practice ID into its address and back', () => {
    expect(practiceEmail('P-07')).toBe('p-07@practice.udvasito.invalid');
    expect(practiceIdFromEmail('p-07@practice.udvasito.invalid')).toBe('P-07');
    expect(practiceIdFromEmail(' P-10@PRACTICE.UDVASITO.INVALID ')).toBe('P-10');
  });

  it('knows no other address', () => {
    for (const email of [
      'someone@gmail.com',
      'p-7@practice.udvasito.invalid',
      'p-007@practice.udvasito.invalid',
      'p-07@practice.udvasito.invalid.evil.com',
      'x.p-07@practice.udvasito.invalid',
      'p-07@udvasito.invalid',
    ])
      expect(practiceIdFromEmail(email)).toBeNull();
  });
});

describe('nextPracticeId', () => {
  it('gives the lowest free ID', () => {
    expect(nextPracticeId([], 10)).toBe('P-01');
    expect(nextPracticeId(['P-01', 'P-02', 'P-04'], 10)).toBe('P-03');
  });

  it('stops at the limit', () => {
    const all = Array.from({ length: 10 }, (_, i) => `P-${String(i + 1).padStart(2, '0')}`);
    expect(nextPracticeId(all, 10)).toBeNull();
    expect(nextPracticeId(all, 11)).toBe('P-11');
    expect(nextPracticeId([], 0)).toBeNull();
  });

  it('never goes past two digits', () => {
    const all = Array.from({ length: 99 }, (_, i) => `P-${String(i + 1).padStart(2, '0')}`);
    expect(nextPracticeId(all, 500)).toBeNull();
  });

  it('sorts IDs in order', () => {
    expect(['P-10', 'P-02', 'P-01'].sort(comparePracticeIds)).toEqual(['P-01', 'P-02', 'P-10']);
  });
});

describe('parsePracticeSignIn (VAL-27)', () => {
  it('accepts an ID and a 6-digit PIN', () => {
    expect(parsePracticeSignIn('P-07', '123456')).toEqual({ practiceId: 'P-07', pin: '123456' });
  });

  it('accepts Bangla digits, spaces and a lower-case p', () => {
    expect(parsePracticeSignIn(' p-০৭ ', '১২৩ ৪৫৬')).toEqual({ practiceId: 'P-07', pin: '123456' });
  });

  it('refuses anything else', () => {
    expect(parsePracticeSignIn('P-7', '123456')).toBeNull();
    expect(parsePracticeSignIn('07', '123456')).toBeNull();
    expect(parsePracticeSignIn('P-07', '12345')).toBeNull();
    expect(parsePracticeSignIn('P-07', '1234567')).toBeNull();
    expect(parsePracticeSignIn('P-07', '12a456')).toBeNull();
    expect(parsePracticeSignIn('', '')).toBeNull();
  });
});

describe('pinFromRandom', () => {
  it('makes six digits, keeping leading zeros', () => {
    expect(pinFromRandom(() => 42)).toBe('000042');
    expect(pinFromRandom(() => 999_999)).toBe('999999');
    expect(pinFromRandom(() => 1_000_000)).toBe('000000');
  });

  it('skips values that would make some PINs likelier', () => {
    const values = [2 ** 32 - 1, 4_294_000_000, 7];
    expect(pinFromRandom(() => values.shift() ?? 0)).toBe('000007');
  });
});

describe('inBangladesh', () => {
  it('accepts points in the country and refuses others', () => {
    expect(inBangladesh(22.3569, 91.7832)).toBe(true); // Chattogram
    expect(inBangladesh(23.8103, 90.4125)).toBe(true); // Dhaka
    expect(inBangladesh(28.6139, 77.209)).toBe(false); // Delhi
    expect(inBangladesh(0, 0)).toBe(false);
    expect(inBangladesh(Number.NaN, 91)).toBe(false);
  });
});

describe('practice PIN lock', () => {
  const MIN = 60_000;
  it('locks for 15 minutes from the 5th wrong PIN within 15 minutes', () => {
    let state = {};
    for (const minute of [0, 1, 2, 3]) state = afterWrongPin(state, minute * MIN);
    expect(pinLocked(state, 3 * MIN)).toBe(false);
    state = afterWrongPin(state, 14 * MIN);
    expect(state).toEqual({ pinFailures: [], pinLockedUntil: 14 * MIN + PIN_LOCK_MS });
    expect(pinLocked(state, 28 * MIN)).toBe(true);
    expect(pinLocked(state, 29 * MIN)).toBe(false);
  });

  it('forgets wrong PINs older than 15 minutes', () => {
    let state = {};
    for (const minute of [0, 1, 2, 3]) state = afterWrongPin(state, minute * MIN);
    state = afterWrongPin(state, 16 * MIN);
    expect(state).toEqual({ pinFailures: [2 * MIN, 3 * MIN, 16 * MIN] });
    expect(pinLocked(state, 16 * MIN)).toBe(false);
  });
});
