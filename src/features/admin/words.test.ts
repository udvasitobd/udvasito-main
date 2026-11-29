import { createInstance } from 'i18next';
import { describe, expect, it } from 'vitest';

import bnAdmin from '@/i18n/bn.admin.json';
import bnMain from '@/i18n/bn.json';
import enAdmin from '@/i18n/en.admin.json';
import enMain from '@/i18n/en.json';

import { areaLabel, consentKey, donorGroupWords, languageKey, roleKey, statusKey, volunteerStatusKey } from './words';

const en = { ...enMain, ...enAdmin };
const bn = { ...bnMain, ...bnAdmin };

const keys = new Set(Object.keys(en));

describe('admin words', () => {
  it('every role, status, consent kind and language has copy in both languages', () => {
    const all = [
      ...(['member', 'volunteer', 'admin', 'superadmin'] as const).map(roleKey),
      ...(['active', 'frozen', 'suspended', 'banned', 'deletion_pending', 'underage_blocked'] as const).map(statusKey),
      ...(['terms_privacy', 'donor_health_contact', 'volunteer_number_display'] as const).map(consentKey),
      ...(['pending', 'approved', 'rejected', 'revoked'] as const).map(volunteerStatusKey),
      languageKey('en'),
      languageKey('bn'),
    ];
    for (const key of all) {
      expect(keys.has(key), key).toBe(true);
      expect(Object.keys(bn)).toContain(key);
    }
  });

  it('names a whole district', async () => {
    const t = await createInstance().init({
      lng: 'bn',
      resources: { en: { translation: en }, bn: { translation: bn } },
    });
    const district = { level: 'district' as const, nameEn: 'Chattogram', nameBn: 'চট্টগ্রাম' };
    expect(areaLabel(district, 'bn', t)).toBe('চট্টগ্রাম · পুরো জেলা');
    expect(donorGroupWords('A-', t)).toBe('A−');
    expect(donorGroupWords('unknown', t)).toBe(t('blood.notSure'));
    expect(areaLabel({ ...district, level: 'upazila', nameEn: 'Kotwali', nameBn: 'কোতোয়ালী' }, 'en', t)).toBe(
      'Kotwali',
    );
  });
});
