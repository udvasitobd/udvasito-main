/** SCR-M02 "Fill the form for me": the intake's findings → the form, never over what the person chose by hand. */
import { describe, expect, it } from 'vitest';

import {
  applyIntake,
  fillFromRules,
  fillFromServer,
  fillKeyOf,
  missingIn,
  type FillKey,
  type IntakeFill,
} from './intakeFill';
import { emptyRequestForm, REPEAT_KEPT, repeatRequestForm, type ChosenHospital } from './requestForm';

const hospital: ChosenHospital = {
  _id: 'h1',
  nameEn: 'Test Hospital',
  nameBn: 'টেস্ট হাসপাতাল',
  divisionId: 'v1',
  districtId: 'd1',
  upazila: { _id: 'u1', nameEn: 'Panchlaish', nameBn: 'পাঁচলাইশ' },
};
const other: ChosenHospital = { ...hospital, _id: 'h2', nameEn: 'Other Hospital' };
const blank = emptyRequestForm({ dengue: false, myPhone: '+8801711111111' });
const none = new Set<FillKey>();
const apply = (fill: IntakeFill, touched: ReadonlySet<FillKey> = none, form = blank) =>
  applyIntake(form, fill, touched);

describe('applyIntake', () => {
  it('fills every part the text states and lists them', () => {
    const { form, filled } = apply({
      bloodGroup: 'B+',
      component: 'platelets',
      isDengue: true,
      units: 2,
      hospital,
      neededBy: { mode: 'pick', date: '2026-12-04', time: '09:00' },
      contactPhone: '+8801812345678',
    });
    expect(form).toMatchObject({
      bloodGroup: 'B+',
      component: 'platelets',
      isDengue: true,
      units: 2,
      hospital,
      notInList: false,
      neededBy: 'pick',
      pickDate: '2026-12-04',
      pickTime: '09:00',
      contactPhone: '01812345678',
    });
    expect(filled).toEqual(['bloodGroup', 'component', 'units', 'place', 'neededBy', 'contactPhone']);
  });

  it('never overwrites a part the person changed by hand', () => {
    const mine = { ...blank, bloodGroup: 'O-' as const, units: 3, neededBy: 'now' as const };
    const touched = new Set<FillKey>(['bloodGroup', 'units', 'neededBy', 'contactPhone', 'place', 'component']);
    const { form, filled } = apply(
      {
        bloodGroup: 'B+',
        units: 2,
        neededBy: { mode: 'today' },
        contactPhone: '+8801812345678',
        hospital,
        isDengue: true,
      },
      touched,
      mine,
    );
    expect(form).toEqual(mine);
    expect(filled).toEqual([]);
  });

  it('“Request again”: the copied group, type, bags and place stay; “Needed by” and the contact still fill', () => {
    const copy = repeatRequestForm({
      bloodGroup: 'O-',
      component: 'platelets',
      isDengue: true,
      unitsNeeded: 3,
      hospital,
      divisionId: 'v1',
      districtId: 'd1',
      upazilaId: 'u1',
      placeText: null,
      patientName: null,
      ward: null,
      note: null,
    });
    const { form, filled } = apply(
      {
        bloodGroup: 'B+',
        component: 'whole_blood',
        units: 1,
        hospital: other,
        neededBy: { mode: 'today' },
        contactPhone: '+8801812345678',
      },
      new Set(REPEAT_KEPT),
      copy,
    );
    expect(filled).toEqual(['neededBy', 'contactPhone']);
    expect(form).toEqual({ ...copy, neededBy: 'today', contactPhone: '01812345678' });
  });

  it('a value the form already has is not counted again', () => {
    const first = apply({ bloodGroup: 'B+', neededBy: { mode: 'now' }, hospital });
    const again = apply({ bloodGroup: 'B+', neededBy: { mode: 'now' }, hospital, units: 1 }, none, first.form);
    expect(again.form).toEqual(first.form);
    expect(again.filled).toEqual([]);
    expect(apply({ contactPhone: '+8801711111111' }).filled).toEqual([]);
  });

  it('dengue alone keeps the component, and is never switched off by the text', () => {
    expect(apply({ isDengue: true }).form).toMatchObject({ isDengue: true, component: 'whole_blood' });
    const dengue = emptyRequestForm({ dengue: true });
    expect(apply({ isDengue: false, component: 'platelets' }, none, dengue)).toMatchObject({
      form: { isDengue: true, component: 'platelets' },
      filled: [],
    });
  });

  it('an area fills "My place isn\'t in the list" and clears a hospital; a hospital clears the area', () => {
    const area = apply({ divisionId: 'v1', districtId: 'd1', upazilaId: 'u1', placeText: 'Delta Hospital' }, none, {
      ...blank,
      hospital,
    });
    expect(area.form).toMatchObject({
      hospital: null,
      notInList: true,
      divisionId: 'v1',
      districtId: 'd1',
      upazilaId: 'u1',
      placeText: 'Delta Hospital',
    });
    expect(area.filled).toEqual(['place']);
    const back = apply({ hospital: other }, none, area.form);
    expect(back.form).toMatchObject({ hospital: other, notInList: false, districtId: null, placeText: '' });
    expect(apply({ districtId: 'd1' }).form).toMatchObject({ notInList: true, districtId: 'd1', upazilaId: null });
    expect(
      apply({ districtId: 'd1', divisionId: 'v1', upazilaId: 'u1', placeText: 'X Y' }, none, area.form).filled,
    ).toEqual(['place']);
    const sameArea = { divisionId: 'v1', districtId: 'd1', upazilaId: 'u1', placeText: 'Delta Hospital' };
    expect(apply(sameArea, none, area.form).filled).toEqual([]);
  });

  it('needed-by: a chip or a picked date and time', () => {
    expect(apply({ neededBy: { mode: 'tomorrow' } }).form.neededBy).toBe('tomorrow');
    const picked = apply({ neededBy: { mode: 'pick', date: '2026-12-05', time: '16:00' } }).form;
    expect(apply({ neededBy: { mode: 'pick', date: '2026-12-05', time: '16:00' } }, none, picked).filled).toEqual([]);
    expect(apply({ neededBy: { mode: 'pick', date: '2026-12-05', time: '17:00' } }, none, picked).form.pickTime).toBe(
      '17:00',
    );
  });
});

describe('fills from the two parsers', () => {
  it('the device parse: no hospital id (the device has no list)', () => {
    expect(fillFromRules({ bloodGroup: 'A+', hospitalId: 'x', units: 2, contactPhone: '+8801812345678' })).toEqual({
      bloodGroup: 'A+',
      units: 2,
      contactPhone: '+8801812345678',
    });
    expect(fillFromRules({ districtId: 'd1', upazilaId: 'u1', placeText: 'P' })).toEqual({
      districtId: 'd1',
      upazilaId: 'u1',
      placeText: 'P',
    });
  });

  it('the server answer: the hospital id becomes the chosen hospital; the number comes as extractedPhone', () => {
    expect(fillFromServer({ hospitalId: 'h2', bloodGroup: 'B+' }, [hospital, other], '+8801812345678')).toEqual({
      bloodGroup: 'B+',
      hospital: other,
      contactPhone: '+8801812345678',
    });
    expect(fillFromServer({ hospitalId: 'h9' }, [hospital])).toEqual({});
  });

  it('every intake field belongs to one form part', () => {
    expect(
      (
        [
          'bloodGroup',
          'component',
          'isDengue',
          'units',
          'hospitalId',
          'divisionId',
          'districtId',
          'upazilaId',
          'placeText',
          'neededBy',
          'contactPhone',
        ] as const
      ).map(fillKeyOf),
    ).toEqual([
      'bloodGroup',
      'component',
      'component',
      'units',
      'place',
      'place',
      'place',
      'place',
      'place',
      'neededBy',
      'contactPhone',
    ]);
  });
});

describe('missingIn', () => {
  it('a group, a place and a time are required', () => {
    expect(missingIn(blank)).toEqual(['bloodGroup', 'place', 'neededBy']);
    expect(missingIn({ ...blank, bloodGroup: 'B+', hospital, neededBy: 'now' })).toEqual([]);
    const area = { ...blank, notInList: true, districtId: 'd1', upazilaId: 'u1' };
    expect(missingIn(area)).toContain('place');
    expect(missingIn({ ...area, placeText: '   ' })).toContain('place');
    expect(missingIn({ ...area, placeText: 'Delta' })).not.toContain('place');
  });
});
