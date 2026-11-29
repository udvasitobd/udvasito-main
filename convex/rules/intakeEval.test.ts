import { describe, expect, it } from 'vitest';

import { evalFound } from './intakeEval';

const NAMES = new Map([['h1', 'Chittagong Medical College Hospital']]);

describe('evalFound', () => {
  it('keeps the six scored fields, with the hospital as its English name', () => {
    expect(
      evalFound(
        {
          bloodGroup: 'B+',
          component: 'platelets',
          units: 2,
          isDengue: true,
          hospitalId: 'h1',
          neededBy: { mode: 'tomorrow' },
        },
        NAMES,
      ),
    ).toEqual({
      bloodGroup: 'B+',
      component: 'platelets',
      units: 2,
      isDengue: true,
      hospital: 'Chittagong Medical College Hospital',
      neededBy: { mode: 'tomorrow' },
    });
  });

  it('never passes on the contact number or the place fields', () => {
    const found = evalFound(
      { contactPhone: '01712345678', districtId: 'd1', upazilaId: 'u1', placeText: 'Ward 5', bloodGroup: 'O-' },
      NAMES,
    );
    expect(found).toEqual({ bloodGroup: 'O-' });
  });

  it('leaves out an unknown hospital and every empty field', () => {
    expect(evalFound({ hospitalId: 'gone' }, NAMES)).toEqual({});
    expect(Object.keys(evalFound({}, NAMES))).toEqual([]);
  });
});
