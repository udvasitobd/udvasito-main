import { SETTING_DEFS, SETTING_KEYS } from '@convex/rules/settings';
import { describe, expect, it } from 'vitest';

import bn from '@/i18n/bn.admin.json';
import en from '@/i18n/en.admin.json';

import { SETTING_UNIT, settingLines, type Unit } from './settingsView';

const UNITS: Unit[] = ['years', 'kg', 'days', 'hours', 'minutes', 'seconds', 'km', 'percent'];

describe('settingLines', () => {
  it('shows a plain number with its unit, and booleans and text as they are', () => {
    expect(settingLines('intervalWholeMaleDays', 90, null)).toEqual([
      { field: null, pieces: [{ kind: 'number', n: 90, unit: 'days' }] },
    ]);
    expect(settingLines('waveCount', 3, null)).toEqual([
      { field: null, pieces: [{ kind: 'number', n: 3, unit: null }] },
    ]);
    expect(settingLines('emailSignInEnabled', false, null)).toEqual([
      { field: null, pieces: [{ kind: 'bool', on: false }] },
    ]);
    expect(settingLines('consentVersion', '2026-11-28-pilot', null)).toEqual([
      { field: null, pieces: [{ kind: 'text', text: '2026-11-28-pilot' }] },
    ]);
    expect(settingLines('apkUrl', '', null)).toEqual([{ field: null, pieces: [{ kind: 'empty' }] }]);
  });

  it('splits lists into pieces and grouped settings into one line per field', () => {
    expect(settingLines('waveSizes', [10, 25, 50], null)[0]?.pieces).toHaveLength(3);
    expect(settingLines('waveIntervalMin', { now: 5, today: 15, later: 30 }, null)).toEqual([
      { field: 'now', pieces: [{ kind: 'number', n: 5, unit: 'minutes' }] },
      { field: 'today', pieces: [{ kind: 'number', n: 15, unit: 'minutes' }] },
      { field: 'later', pieces: [{ kind: 'number', n: 30, unit: 'minutes' }] },
    ]);
    expect(settingLines('noShowPenalty', { count: 2, days: 90 }, null)).toEqual([
      { field: 'count', pieces: [{ kind: 'number', n: 2, unit: null }] },
      { field: 'days', pieces: [{ kind: 'number', n: 90, unit: 'days' }] },
    ]);
    expect(settingLines('medicalReviewer', { name: '', reviewedAt: 1_700_000_000_000 }, null)).toEqual([
      { field: 'name', pieces: [{ kind: 'empty' }] },
      { field: 'reviewedAt', pieces: [{ kind: 'date', at: 1_700_000_000_000 }] },
    ]);
    expect(settingLines('pilotDistrictIds', ['abc'], null)).toEqual([
      { field: null, pieces: [{ kind: 'place', id: 'abc' }] },
    ]);
    expect(settingLines('pilotDistrictIds', [], null)).toEqual([{ field: null, pieces: [{ kind: 'empty' }] }]);
  });

  it('shows a hidden phone number only as set / not set', () => {
    expect(settingLines('fallbackContactPhone', null, { field: null, set: true })).toEqual([
      { field: null, pieces: [{ kind: 'phone', set: true }] },
    ]);
    const lines = settingLines('verification', { telegram: true }, { field: 'whatsappNumber', set: false });
    expect(lines.at(-1)).toEqual({ field: 'whatsappNumber', pieces: [{ kind: 'phone', set: false }] });
  });

  it('gives a unit only to numeric settings, and every unit and label has English and Bangla copy', () => {
    const english = en as Record<string, string>;
    const bangla = bn as Record<string, string>;
    for (const key of Object.keys(SETTING_UNIT) as (keyof typeof SETTING_DEFS)[]) {
      expect(typeof SETTING_DEFS[key].default === 'number' || typeof SETTING_DEFS[key].default === 'object').toBe(true);
    }
    for (const key of SETTING_KEYS) {
      expect(english[`admin.setting.${key}`], key).toBeTruthy();
      expect(bangla[`admin.setting.${key}`], key).toBeTruthy();
    }
    for (const unit of UNITS) {
      for (const form of ['_one', '_other']) {
        expect(english[`admin.settingUnit.${unit}${form}`], unit).toContain('{{value}}');
        expect(bangla[`admin.settingUnit.${unit}${form}`], unit).toContain('{{value}}');
      }
    }
  });
});
