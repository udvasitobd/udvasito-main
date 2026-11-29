import { describe, expect, it } from 'vitest';

import bnJson from '@/i18n/bn.json';
import enJson from '@/i18n/en.json';

import { GUIDE_BRANDS, GUIDE_STEPS_MAX, guideBrand, guideStepKeys } from './brand';

const en: Record<string, string> = enJson;
const bn: Record<string, string> = bnJson;

describe('guideBrand', () => {
  it('maps the test phones and the common makers in Bangladesh', () => {
    expect(guideBrand('POCO', 'Xiaomi')).toBe('xiaomi');
    expect(guideBrand('Redmi', 'Xiaomi')).toBe('xiaomi');
    expect(guideBrand('iQOO', 'vivo')).toBe('vivo');
    expect(guideBrand('samsung', 'samsung')).toBe('samsung');
    expect(guideBrand('realme', 'realme')).toBe('oppo_realme');
    expect(guideBrand('OPPO', 'OPPO')).toBe('oppo_realme');
    expect(guideBrand('OnePlus', 'OnePlus')).toBe('oppo_realme');
    expect(guideBrand('TECNO', 'TECNO MOBILE LIMITED')).toBe('tecno_infinix');
    expect(guideBrand('Infinix', 'INFINIX MOBILITY LIMITED')).toBe('tecno_infinix');
    expect(guideBrand('itel', 'itel')).toBe('tecno_infinix');
  });

  it('reads the brand first, then the maker; anything else gets the general steps', () => {
    expect(guideBrand(undefined, 'Xiaomi')).toBe('xiaomi');
    expect(guideBrand('', null, 'vivo')).toBe('vivo');
    expect(guideBrand('google', 'Google')).toBe('other');
    expect(guideBrand('motorola', 'motorola')).toBe('other');
    expect(guideBrand()).toBe('other');
  });
});

describe('alert-guide steps (roadmap §5.5, DEP-08)', () => {
  it('every brand has 2–4 consecutive steps in both languages, each ≤ 80 characters', () => {
    for (const brand of GUIDE_BRANDS) {
      const keys = guideStepKeys(brand, (key) => key in en);
      expect(keys.length, brand).toBeGreaterThanOrEqual(2);
      expect(keys.length, brand).toBeLessThanOrEqual(GUIDE_STEPS_MAX);
      expect(
        guideStepKeys(brand, (key) => key in bn),
        brand,
      ).toEqual(keys);
      for (const key of keys) {
        expect([...en[key]!].length, key).toBeLessThanOrEqual(80);
        expect([...bn[key]!].length, key).toBeLessThanOrEqual(80);
      }
    }
  });

  it('no step key outside the brands and the 4 steps', () => {
    const pattern = new RegExp(`^alertGuide\\.brand\\.(${GUIDE_BRANDS.join('|')})\\.step[1-${GUIDE_STEPS_MAX}]$`);
    const stray = Object.keys(en).filter((key) => key.startsWith('alertGuide.brand.') && !pattern.test(key));
    expect(stray).toEqual([]);
  });

  it('stops at the first missing step', () => {
    const present = new Set(['alertGuide.brand.vivo.step1', 'alertGuide.brand.vivo.step3']);
    expect(guideStepKeys('vivo', (key) => present.has(key))).toEqual(['alertGuide.brand.vivo.step1']);
  });
});
