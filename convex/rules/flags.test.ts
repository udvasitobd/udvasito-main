import { describe, expect, it } from 'vitest';

import {
  DEFAULT_MONEY_WORDS,
  farmingPlaceKey,
  farmingSignals,
  farmingWindowStart,
  moneyWordPattern,
  moneyWordsIn,
  type FarmingRequest,
} from './flags';
import { defaultSettings } from './settings';
import { DAY_MS } from './time';

const rules = defaultSettings();

describe('money words (Q-050)', () => {
  it('the default list is the moneyWords default, and every entry is a usable pattern', () => {
    expect(rules.moneyWords).toEqual(DEFAULT_MONEY_WORDS);
    for (const word of DEFAULT_MONEY_WORDS) expect(moneyWordPattern(word), word).not.toBeNull();
  });

  it.each([
    ['Please send bKash for transport', ['bkash*']],
    ['BKASH number in the note', ['bkash*']],
    ['bkash-e 500 pathan', ['bkash*']],
    ['Need 500tk for the blood bank', ['tk']],
    ['৳৫০০ লাগবে', ['৳']],
    ['send   money first', ['money', 'send money']],
    ['বিকাশে ৫০০ টাকা পাঠান', ['বিকাশ*', 'টাকা*']],
    ['টাকার দরকার', ['টাকা*']],
    ['রক্ত ব্যাংকের খরচ দিতে হবে', ['খরচ*']],
  ])('finds the money words in %j', (text, expected) => {
    expect(moneyWordsIn([text], DEFAULT_MONEY_WORDS)).toEqual(expected);
  });

  it.each([
    'Ward 4, second floor. Please come before noon.',
    'Feel free to call any time',
    'Payday is not relevant; rocketship toy',
    'Mother is in the ICU',
    'ওয়ার্ড ৪, দ্বিতীয় তলা। দুপুরের আগে আসুন।',
    'ফিরে এসে ফোন করবেন',
  ])('finds nothing in an ordinary note: %j', (text) => {
    expect(moneyWordsIn([text], DEFAULT_MONEY_WORDS)).toEqual([]);
  });

  it('reads every field given, skips missing ones, and lists each word once in list order', () => {
    expect(
      moneyWordsIn([undefined, 'Ward 4', '', 'cash please', 'more CASH, then bkash'], DEFAULT_MONEY_WORDS),
    ).toEqual(['bkash*', 'cash']);
    expect(moneyWordsIn([], DEFAULT_MONEY_WORDS)).toEqual([]);
    expect(moneyWordsIn([undefined, ''], DEFAULT_MONEY_WORDS)).toEqual([]);
  });

  it('uses the list from the settings, ignoring entries with no word in them', () => {
    expect(moneyWordPattern('  ')).toBeNull();
    expect(moneyWordPattern('*')).toBeNull();
    expect(moneyWordPattern('a*b')).toBeNull();
    expect(moneyWordsIn(['Bring a gift'], ['gift', '*', ' '])).toEqual(['gift']);
    expect(moneyWordsIn(['Send bkash'], ['gift'])).toEqual([]);
  });

  it('treats an entry as text, never as a pattern', () => {
    expect(moneyWordsIn(['costs 5.00'], ['5.00'])).toEqual(['5.00']);
    expect(moneyWordsIn(['costs 5x00'], ['5.00'])).toEqual([]);
  });
});

describe('request farming (G-09, Q-050)', () => {
  const ask = (bloodGroup: string, placeKey = 'hospital:h1', closeReason?: string): FarmingRequest => ({
    bloodGroup,
    placeKey,
    ...(closeReason ? { closeReason } : {}),
  });

  it('a family asking for one patient again and again raises nothing', () => {
    const monthly = [ask('B+'), ask('B+', 'hospital:h1', 'fulfilled'), ask('B+', 'hospital:h2', 'not_needed')];
    expect(farmingSignals(monthly, 4, rules)).toEqual([]);
  });

  it('three different blood groups in the window', () => {
    expect(farmingSignals([ask('A+'), ask('B+')], 0, rules)).toEqual([]);
    expect(farmingSignals([ask('A+'), ask('B+'), ask('O-')], 0, rules)).toEqual(['groups']);
  });

  it('"any" and "not sure" are not a blood group of their own', () => {
    expect(farmingSignals([ask('A+'), ask('not_sure'), ask('any')], 0, rules)).toEqual([]);
  });

  it('three different hospitals (or thanas without a hospital)', () => {
    const asks = [ask('A+', 'hospital:h1'), ask('A+', 'hospital:h2'), ask('A+', 'thana:t1')];
    expect(farmingSignals(asks, 0, rules)).toEqual(['places']);
  });

  it('many donors’ numbers received', () => {
    expect(farmingSignals([ask('A+')], 14, rules)).toEqual([]);
    expect(farmingSignals([ask('A+')], 15, rules)).toEqual(['donors']);
  });

  it('requests left to close by themselves (expired), not ones the family closed', () => {
    const left = [ask('A+', 'hospital:h1', 'expired'), ask('A+', 'hospital:h1', 'expired')];
    expect(farmingSignals([...left, ask('A+', 'hospital:h1', 'fulfilled')], 0, rules)).toEqual([]);
    expect(farmingSignals([...left, ask('A+', 'hospital:h1', 'expired')], 0, rules)).toEqual(['unclosed']);
  });

  it('lists every pattern found', () => {
    const asks = [ask('A+', 'thana:t1', 'expired'), ask('B+', 'thana:t2', 'expired'), ask('O+', 'thana:t3', 'expired')];
    expect(farmingSignals(asks, 20, rules)).toEqual(['groups', 'places', 'donors', 'unclosed']);
  });

  it('reads every line from the settings', () => {
    const strict = { requestFarmingFlag: { days: 7, groups: 2, places: 2, donors: 5, unclosed: 2 } };
    expect(farmingSignals([ask('A+'), ask('B+')], 5, strict)).toEqual(['groups', 'donors']);
    expect(farmingWindowStart(100 * DAY_MS, strict)).toBe(93 * DAY_MS);
    expect(farmingWindowStart(100 * DAY_MS, rules)).toBe(70 * DAY_MS);
  });

  it('a request is at its hospital, or at its thana when none was chosen', () => {
    expect(farmingPlaceKey({ hospitalId: 'h9', upazilaId: 't1' })).toBe('hospital:h9');
    expect(farmingPlaceKey({ upazilaId: 't1' })).toBe('thana:t1');
  });
});
