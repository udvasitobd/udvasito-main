import { describe, expect, it } from 'vitest';

import {
  applyErrors,
  applyFormFrom,
  choosePlace,
  emptyApplyForm,
  shownAreas,
  tickUpazila,
  tickWholeDistrict,
  toApplyArgs,
  type ApplyForm,
} from './applyForm';

const filled = (): ApplyForm => ({
  ...emptyApplyForm(),
  divisionId: 'div',
  districtId: 'ctg',
  upazilaIds: ['kotwali'],
  motivation: 'I want families to find blood fast.',
  consent: true,
});

describe('SCR-V01 form', () => {
  it('an empty form shows every check', () => {
    expect(applyErrors(emptyApplyForm())).toEqual({
      areas: 'validation.VAL-16.areas',
      motivation: 'validation.VAL-16.motivation',
      consent: 'validation.VAL-15.invalid',
    });
    expect(applyErrors({ ...filled(), institution: 'x'.repeat(81) })).toEqual({
      institution: 'validation.VAL-22.invalid',
    });
    expect(applyErrors(filled())).toEqual({});
  });

  it('ticks thanas and whole districts without repeats; another district keeps what was ticked', () => {
    let form = tickUpazila(filled(), 'panchlaish', true);
    form = tickUpazila(form, 'panchlaish', true);
    expect(form.upazilaIds).toEqual(['kotwali', 'panchlaish']);
    form = tickUpazila(form, 'kotwali', false);
    expect(form.upazilaIds).toEqual(['panchlaish']);

    form = tickWholeDistrict(form, 'ctg', true);
    expect(form.districtIds).toEqual(['ctg']);
    expect(tickWholeDistrict(form, 'ctg', false).districtIds).toEqual([]);
    expect(applyErrors({ ...form, upazilaIds: [] })).toEqual({});

    const moved = choosePlace(form, 'district', 'cox');
    expect(moved).toMatchObject({ districtId: 'cox', upazilaIds: ['panchlaish'], districtIds: ['ctg'] });
    expect(choosePlace(moved, 'division', 'div')).toBe(moved);
    expect(choosePlace(moved, 'division', 'dhaka')).toMatchObject({ divisionId: 'dhaka', districtId: null });
  });

  it('lists whole districts first and hides the thanas they already cover', () => {
    const parents: Record<string, string> = { anwara: 'ctg', ukhia: 'cox' };
    const parentOf = (id: string) => parents[id] ?? null;
    expect(shownAreas({ upazilaIds: ['anwara', 'ukhia', 'unknown'], districtIds: [] }, parentOf)).toEqual([
      { id: 'anwara', whole: false },
      { id: 'ukhia', whole: false },
      { id: 'unknown', whole: false },
    ]);
    expect(shownAreas({ upazilaIds: ['anwara', 'ukhia'], districtIds: ['ctg'] }, parentOf)).toEqual([
      { id: 'ctg', whole: true },
      { id: 'ukhia', whole: false },
    ]);
  });

  it('builds the arguments and comes back after a rejection without the consent tick', () => {
    expect(
      toApplyArgs({ ...filled(), institution: '  CU  ', motivation: '  Ready to help at night.  ' }, 'v1'),
    ).toEqual({
      upazilaIds: ['kotwali'],
      districtIds: [],
      institution: 'CU',
      motivation: 'Ready to help at night.',
      consentVersion: 'v1',
    });
    expect(toApplyArgs({ ...filled(), institution: '   ' }, 'v1')).not.toHaveProperty('institution');

    expect(
      applyFormFrom({
        areas: [
          { _id: 'ctg', level: 'district' },
          { _id: 'ukhia', level: 'upazila' },
        ],
        institution: null,
        motivation: 'I can help on weekends.',
      }),
    ).toEqual({
      ...emptyApplyForm(),
      upazilaIds: ['ukhia'],
      districtIds: ['ctg'],
      motivation: 'I can help on weekends.',
    });
  });
});
