import { describe, expect, it } from 'vitest';

import { checkHospitalFields, hospitalSearchText, splitAliases, type HospitalInput } from './hospitals';

describe('splitAliases', () => {
  it('splits on ;, trims, drops empties and case-insensitive repeats', () => {
    expect(splitAliases(' CMCH ; চমেক;;Chittagong  Medical; cmch ;')).toEqual(['CMCH', 'চমেক', 'Chittagong Medical']);
  });

  it('returns nothing for an empty column', () => {
    expect(splitAliases('')).toEqual([]);
    expect(splitAliases(' ; ')).toEqual([]);
  });
});

describe('hospitalSearchText', () => {
  it('joins lower-case names and aliases once each', () => {
    expect(hospitalSearchText('Chittagong Medical College Hospital', 'চট্টগ্রাম মেডিকেল কলেজ হাসপাতাল', ['CMCH', 'চমেক', 'cmch'])).toBe(
      'chittagong medical college hospital চট্টগ্রাম মেডিকেল কলেজ হাসপাতাল cmch চমেক',
    );
  });

  it('collapses spaces and skips empty terms', () => {
    expect(hospitalSearchText('  A   B ', '', [' '])).toBe('a b');
  });
});

describe('checkHospitalFields (SCR-A11, VAL-30 – VAL-34, Q-089)', () => {
  const form: HospitalInput = {
    nameEn: '  Chattogram   Medical College Hospital ',
    nameBn: 'চট্টগ্রাম মেডিকেল কলেজ হাসপাতাল',
    aliases: 'CMCH; চমেক; cmch',
    address: ' 57 K.B. Fazlul Kader Road ',
    bloodBankPhone: '',
    lat: '22.3592',
    lng: '91.8317',
  };
  const errorsOf = (changes: Partial<HospitalInput>) => {
    const result = checkHospitalFields({ ...form, ...changes });
    return result.ok ? [] : result.errors.map((e) => `${e.field} ${e.messageKey}`);
  };

  it('stores tidy names, the short names once each, the address and the point', () => {
    expect(checkHospitalFields(form)).toEqual({
      ok: true,
      value: {
        nameEn: 'Chattogram Medical College Hospital',
        nameBn: 'চট্টগ্রাম মেডিকেল কলেজ হাসপাতাল',
        aliases: ['CMCH', 'চমেক'],
        address: '57 K.B. Fazlul Kader Road',
        lat: 22.3592,
        lng: 91.8317,
      },
    });
    expect(checkHospitalFields({ ...form, aliases: '', address: '  ' })).toMatchObject({
      ok: true,
      value: { aliases: [] },
    });
    const empty = checkHospitalFields({ ...form, address: '' });
    expect(empty.ok && 'address' in empty.value).toBe(false);
  });

  it('VAL-30: both names 2–120 characters; the Bangla one in Bangla', () => {
    expect(errorsOf({ nameEn: 'A' })).toEqual(['nameEn validation.VAL-30.invalid']);
    expect(errorsOf({ nameEn: 'x'.repeat(121) })).toEqual(['nameEn validation.VAL-30.invalid']);
    expect(errorsOf({ nameBn: ' ' })).toEqual(['nameBn validation.VAL-30.invalid']);
    expect(errorsOf({ nameBn: 'Chattogram Medical' })).toEqual(['nameBn validation.VAL-30.bangla']);
  });

  it('VAL-31: up to 20 short names of at most 40 characters', () => {
    const many = Array.from({ length: 21 }, (_, i) => `N${i}`).join(';');
    expect(errorsOf({ aliases: many })).toEqual(['aliases validation.VAL-31.invalid']);
    expect(errorsOf({ aliases: 'x'.repeat(41) })).toEqual(['aliases validation.VAL-31.invalid']);
    expect(errorsOf({ aliases: Array.from({ length: 20 }, (_, i) => `N${i}`).join(';') })).toEqual([]);
  });

  it('VAL-32: a mobile (stored +8801…) or a landline starting 0 and an area code; Bangla digits too', () => {
    const phoneOf = (bloodBankPhone: string) => {
      const result = checkHospitalFields({ ...form, bloodBankPhone });
      return result.ok ? (result.value.bloodBankPhone ?? null) : 'error';
    };
    expect(phoneOf('01712-345678')).toBe('+8801712345678');
    expect(phoneOf('০১৭১২৩৪৫৬৭৮')).toBe('+8801712345678');
    expect(phoneOf('031-619400')).toBe('031619400');
    expect(phoneOf('(02) 5516 5088')).toBe('0255165088');
    expect(phoneOf('  ')).toBeNull();
    for (const bad of ['01212345678', '12345', '031-61', 'call 031619400', '0312345678901'])
      expect(phoneOf(bad), bad).toBe('error');
    expect(errorsOf({ bloodBankPhone: '123' })).toEqual(['bloodBankPhone validation.VAL-32.invalid']);
  });

  it('VAL-33: a point inside Bangladesh, typed (Bangla digits too)', () => {
    expect(checkHospitalFields({ ...form, lat: '২২.৩৫', lng: '৯১.৮৩' })).toMatchObject({
      ok: true,
      value: { lat: 22.35, lng: 91.83 },
    });
    for (const [lat, lng] of [
      ['', '91.83'],
      ['91.83', '22.35'],
      ['north', '91.83'],
      ['22.35', ''],
    ])
      expect(errorsOf({ lat, lng }), `${lat},${lng}`).toEqual(['location validation.VAL-33.invalid']);
  });

  it('VAL-34: an address of at most 200 characters; every error at once', () => {
    expect(errorsOf({ address: 'x'.repeat(201) })).toEqual(['address validation.VAL-34.invalid']);
    const everything = {
      nameEn: '',
      nameBn: '',
      aliases: 'x'.repeat(41),
      address: 'x'.repeat(201),
      bloodBankPhone: '1',
      lat: '',
    };
    expect(errorsOf(everything)).toEqual([
      'nameEn validation.VAL-30.invalid',
      'nameBn validation.VAL-30.invalid',
      'aliases validation.VAL-31.invalid',
      'address validation.VAL-34.invalid',
      'bloodBankPhone validation.VAL-32.invalid',
      'location validation.VAL-33.invalid',
    ]);
  });
});
