/**
 * AI intake output → form fields (specs §6.10, PRD §6.1, Q-052 #4): the reply is checked against the schema, the AI
 * only fills what the rules left empty, and every filled field is listed for the "AI suggested" marker. Hospitals and
 * places are test data only.
 */
import { describe, expect, it } from 'vitest';

import { aiDateTime, mergeAiIntake, readAiIntake, type AiIntake } from './intakeMerge';
import { parseIntake, type IntakeRefData } from './intakeParser';

const ref: IntakeRefData = {
  hospitals: [
    {
      _id: 'h_cmch',
      nameEn: 'Chittagong Medical College Hospital',
      nameBn: 'চট্টগ্রাম মেডিকেল কলেজ হাসপাতাল',
      aliases: ['CMCH'],
    },
    { _id: 'h_park', nameEn: 'Parkview Hospital', nameBn: 'পার্কভিউ হাসপাতাল', aliases: ['Parkview'] },
    { _id: 'h_metro_a', nameEn: 'Metro Clinic North', nameBn: 'মেট্রো ক্লিনিক উত্তর', aliases: ['Metro'] },
    { _id: 'h_metro_b', nameEn: 'Metro Clinic South', nameBn: 'মেট্রো ক্লিনিক দক্ষিণ', aliases: ['Metro'] },
  ],
  districts: [
    { _id: 'd_ctg', nameEn: 'Chattogram', nameBn: 'চট্টগ্রাম', divisionId: 'v_ctg' },
    { _id: 'd_dhk', nameEn: 'Dhaka', nameBn: 'ঢাকা', divisionId: 'v_dhk' },
  ],
  upazilas: [
    { _id: 'u_panch', nameEn: 'Panchlaish', nameBn: 'পাঁচলাইশ', districtId: 'd_ctg' },
    { _id: 'u_dhan', nameEn: 'Dhanmondi', nameBn: 'ধানমন্ডি', districtId: 'd_dhk' },
  ],
};

/** Thursday 3 Dec 2026, 10:00 in Dhaka (04:00 UTC). */
const NOW = Date.UTC(2026, 11, 3, 4, 0);

const nothing: AiIntake = {
  bloodGroup: null,
  component: null,
  isDengue: null,
  units: null,
  hospitalName: null,
  area: null,
  neededBy: { kind: null, isoDateTime: null },
};
const ai = (fields: Partial<AiIntake>): AiIntake => ({ ...nothing, ...fields });
const merge = (text: string, reply: Partial<AiIntake>) =>
  mergeAiIntake(parseIntake(text, ref, NOW), ai(reply), ref, NOW);

describe('readAiIntake — the reply checked against the schema', () => {
  it('a full, valid reply', () => {
    const raw = JSON.stringify({
      bloodGroup: 'B+',
      component: 'platelets',
      isDengue: true,
      units: 2,
      hospitalName: '  Parkview   Hospital ',
      area: 'Panchlaish',
      neededBy: { kind: 'datetime', isoDateTime: '2026-12-04T09:00' },
    });
    expect(readAiIntake(raw)).toEqual({
      bloodGroup: 'B+',
      component: 'platelets',
      isDengue: true,
      units: 2,
      hospitalName: 'Parkview Hospital',
      area: 'Panchlaish',
      neededBy: { kind: 'datetime', isoDateTime: '2026-12-04T09:00' },
    });
  });

  it('all nulls, or keys missing, read as nothing', () => {
    expect(readAiIntake(JSON.stringify(nothing))).toEqual(nothing);
    expect(readAiIntake('{}')).toEqual(nothing);
    expect(readAiIntake('{"neededBy": null}')).toEqual(nothing);
  });

  it.each(['not json', '', '[]', 'null', '42', '"B+"'])('%j is no reply', (raw) => {
    expect(readAiIntake(raw)).toBeNull();
  });

  it('values outside the schema are dropped one by one', () => {
    const read = readAiIntake(
      JSON.stringify({
        bloodGroup: 'B positive',
        component: 'plasma',
        isDengue: 'yes',
        units: 11,
        hospitalName: 'x'.repeat(121),
        area: '   ',
        neededBy: { kind: 'yesterday', isoDateTime: 5 },
      }),
    );
    expect(read).toEqual(nothing);
    expect(readAiIntake('{"units": 2.5}')?.units).toBeNull();
    expect(readAiIntake('{"units": 0}')?.units).toBeNull();
    expect(readAiIntake('{"units": 10}')?.units).toBe(10);
    expect(readAiIntake('{"bloodGroup": "any"}')?.bloodGroup).toBe('any');
    expect(readAiIntake('{"hospitalName": 7}')?.hospitalName).toBeNull();
  });
});

describe('aiDateTime — the AI\'s "datetime"', () => {
  it('Dhaka time unless an offset is given', () => {
    expect(aiDateTime('2026-12-04T09:00', NOW)).toEqual({ mode: 'pick', date: '2026-12-04', time: '09:00' });
    expect(aiDateTime('2026-12-04 18:30:00', NOW)).toEqual({ mode: 'pick', date: '2026-12-04', time: '18:30' });
    expect(aiDateTime('2026-12-04T03:00:00Z', NOW)).toEqual({ mode: 'pick', date: '2026-12-04', time: '09:00' });
    expect(aiDateTime('2026-12-04T09:00:00+06:00', NOW)).toEqual({ mode: 'pick', date: '2026-12-04', time: '09:00' });
    expect(aiDateTime('2026-12-04T09:00:00.000+0600', NOW)).toEqual({
      mode: 'pick',
      date: '2026-12-04',
      time: '09:00',
    });
  });

  it('a time already past today is Now; another past day, or beyond 30 days, is nothing', () => {
    expect(aiDateTime('2026-12-03T08:00', NOW)).toEqual({ mode: 'now' });
    expect(aiDateTime('2026-12-03T09:56', NOW)).toEqual({ mode: 'pick', date: '2026-12-03', time: '09:56' });
    expect(aiDateTime('2026-12-02T20:00', NOW)).toBeNull();
    expect(aiDateTime('2027-01-02T10:00', NOW)).toEqual({ mode: 'pick', date: '2027-01-02', time: '10:00' });
    expect(aiDateTime('2027-01-02T10:01', NOW)).toBeNull();
  });

  it.each([
    'tomorrow 9am',
    '2026-12-04',
    '2026-12-04T25:00',
    '2026-12-04T09:60',
    '2026-13-04T09:00',
    '04/12/2026 09:00',
  ])('%j is nothing', (iso) => {
    expect(aiDateTime(iso, NOW)).toBeNull();
  });
});

describe('mergeAiIntake — rules first, the AI fills only what is empty', () => {
  it('never overwrites what the rules found', () => {
    const merged = merge('B+ 2 bag CMCH kal sokal', {
      bloodGroup: 'O-',
      units: 4,
      hospitalName: 'Parkview Hospital',
      neededBy: { kind: 'now', isoDateTime: null },
    });
    expect(merged.fields).toMatchObject({
      bloodGroup: 'B+',
      units: 2,
      hospitalId: 'h_cmch',
      neededBy: { mode: 'pick', date: '2026-12-04', time: '09:00' },
    });
    expect(merged.aiFields).toEqual([]);
    expect(merged.missing).toEqual([]);
  });

  it('fills the empty fields and lists them', () => {
    const merged = merge('need blood at Parkview', {
      bloodGroup: 'A-',
      units: 3,
      neededBy: { kind: 'tomorrow', isoDateTime: null },
    });
    expect(merged.fields).toMatchObject({
      bloodGroup: 'A-',
      units: 3,
      hospitalId: 'h_park',
      neededBy: { mode: 'tomorrow' },
    });
    expect(merged.aiFields).toEqual(['bloodGroup', 'units', 'neededBy']);
    expect(merged.missing).toEqual([]);
  });

  it("dengue from the AI means platelets; the AI's own component wins over that default", () => {
    expect(merge('B+ CMCH now', { isDengue: true }).fields).toMatchObject({ isDengue: true, component: 'platelets' });
    expect(merge('B+ CMCH now', { isDengue: true }).aiFields).toEqual(['isDengue', 'component']);
    expect(merge('B+ CMCH now', { isDengue: true, component: 'whole_blood' }).fields.component).toBe('whole_blood');
    expect(merge('B+ CMCH now', { isDengue: false }).fields.isDengue).toBeUndefined();
    expect(merge('B+ CMCH now dengue', { component: 'whole_blood' }).fields.component).toBe('platelets');
  });

  it('a datetime kind becomes a picked time; past days and bad dates fill nothing', () => {
    const later = { kind: 'datetime', isoDateTime: '2026-12-05T16:00' } as const;
    expect(merge('B+ CMCH', { neededBy: later }).fields.neededBy).toEqual({
      mode: 'pick',
      date: '2026-12-05',
      time: '16:00',
    });
    expect(merge('B+ CMCH', { neededBy: { kind: 'datetime', isoDateTime: '2026-11-30T16:00' } }).missing).toEqual([
      'neededBy',
    ]);
    expect(merge('B+ CMCH', { neededBy: { kind: 'datetime', isoDateTime: null } }).fields.neededBy).toBeUndefined();
    expect(merge('B+ CMCH', { neededBy: { kind: 'today', isoDateTime: '2026-12-05T16:00' } }).fields.neededBy).toEqual({
      mode: 'today',
    });
  });

  it("the AI's hospital name is looked up in the list", () => {
    const merged = merge('B+ now', { hospitalName: 'Chittagong Medical College Hospital' });
    expect(merged.fields.hospitalId).toBe('h_cmch');
    expect(merged.aiFields).toEqual(['hospitalId']);
    expect(merged.hospitalCandidates).toEqual(['h_cmch']);
  });

  it("the AI's name settles a choice the message left open — or opens one", () => {
    const settled = merge('B+ now Metro', { hospitalName: 'Metro Clinic North' });
    expect(settled.fields.hospitalId).toBe('h_metro_a');
    expect(settled.hospitalCandidates).toEqual(['h_metro_a']);
    const unsettled = merge('B+ now Metro', { hospitalName: 'Parkview' });
    expect(unsettled.fields.hospitalId).toBeUndefined();
    expect(unsettled.hospitalCandidates).toEqual(['h_metro_a', 'h_metro_b']);
    const opened = merge('B+ now', { hospitalName: 'Metro' });
    expect(opened.fields.hospitalId).toBeUndefined();
    expect(opened.hospitalCandidates).toEqual(['h_metro_a', 'h_metro_b']);
    expect(opened.missing).toEqual(['place']);
  });

  it("a hospital not in the list becomes the place name, with the AI's area", () => {
    const merged = merge('B+ now', { hospitalName: 'Delta Hospital', area: 'Panchlaish, Chattogram' });
    expect(merged.fields).toMatchObject({
      divisionId: 'v_ctg',
      districtId: 'd_ctg',
      upazilaId: 'u_panch',
      placeText: 'Delta Hospital',
    });
    expect(merged.aiFields).toEqual(['divisionId', 'districtId', 'upazilaId', 'placeText']);
    expect(merged.missing).toEqual([]);
  });

  it('the area alone: its thana is the place name; a short or long hospital name is not used', () => {
    expect(merge('B+ now', { area: 'Panchlaish' }).fields.placeText).toBe('Panchlaish');
    expect(merge('B+ now', { hospitalName: 'DH', area: 'পাঁচলাইশ' }).fields.placeText).toBe('পাঁচলাইশ');
    expect(merge('B+ now', { hospitalName: 'x'.repeat(81), area: 'Panchlaish' }).fields.placeText).toBe('Panchlaish');
    expect(merge('B+ now', { area: 'Dhaka' }).fields).toMatchObject({ districtId: 'd_dhk', divisionId: 'v_dhk' });
    expect(merge('B+ now', { area: 'Dhaka' }).missing).toEqual(['place']);
    expect(merge('B+ now', { area: 'somewhere' }).aiFields).toEqual([]);
  });

  it('an area in another district than the message names is not used', () => {
    const merged = merge('B+ now Chattogram', { area: 'Dhanmondi', hospitalName: 'Delta Hospital' });
    expect(merged.fields).toMatchObject({ districtId: 'd_ctg', placeText: 'Delta Hospital' });
    expect(merged.fields.upazilaId).toBeUndefined();
    expect(merged.missing).toEqual(['place']);
    const same = merge('B+ now Chattogram', { area: 'Panchlaish' });
    expect(same.fields).toMatchObject({ districtId: 'd_ctg', upazilaId: 'u_panch' });
    expect(same.aiFields).toEqual(['upazilaId', 'placeText']);
  });

  it('a place the rules found already is kept', () => {
    const merged = merge('B+ now Panchlaish', { hospitalName: 'Parkview Hospital', area: 'Dhanmondi' });
    expect(merged.fields).toMatchObject({ upazilaId: 'u_panch', placeText: 'Panchlaish' });
    expect(merged.fields.hospitalId).toBeUndefined();
    expect(merged.aiFields).toEqual([]);
  });

  it("keeps the rules' confidence and contact number", () => {
    const merged = merge('B+ or O+ CMCH 01712345678', { neededBy: { kind: 'now', isoDateTime: null } });
    expect(merged.confidence.bloodGroup).toBe('low');
    expect(merged.fields.contactPhone).toBe('+8801712345678');
    expect(merged.aiFields).toEqual(['neededBy']);
  });
});
