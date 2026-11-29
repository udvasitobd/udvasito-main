/**
 * SCR-M02 Part A "Fill the form for me" — pure: what the intake found (the device's rules parser first, then
 * `intake.parse`) → the request form. A field the person changed by hand is never overwritten; the text only fills
 * what they have not touched. Each part of the form that changes is reported, so the screen can count it
 * (`request.aiFilled`) and mark the AI's ones (`CMP-AISuggestedField`).
 */
import type { IntakeFields, IntakeNeededBy, RequiredIntakeField } from '@convex/rules/intakeParser';
import type { Component, RequestGroup } from '@convex/rules/request';

import { chooseHospital, nationalPhone, type ChosenHospital, type RequestForm } from './requestForm';

/** The parts of the form the intake can fill (dengue belongs to "what is needed"). */
export type FillKey = 'bloodGroup' | 'component' | 'units' | 'place' | 'neededBy' | 'contactPhone';

export type IntakeFill = {
  bloodGroup?: RequestGroup;
  component?: Component;
  isDengue?: boolean;
  units?: number;
  hospital?: ChosenHospital;
  divisionId?: string;
  districtId?: string;
  upazilaId?: string;
  placeText?: string;
  neededBy?: IntakeNeededBy;
  contactPhone?: string;
};

/** The form part an intake field fills. */
export function fillKeyOf(field: keyof IntakeFields): FillKey {
  switch (field) {
    case 'bloodGroup':
    case 'units':
    case 'neededBy':
    case 'contactPhone':
      return field;
    case 'component':
    case 'isDengue':
      return 'component';
    default:
      return 'place';
  }
}

/** The device's own parse (no hospital or place lists, Q-052 #9) as a fill. */
export function fillFromRules(fields: IntakeFields): IntakeFill {
  const { hospitalId: _hospital, divisionId, districtId, upazilaId, placeText, ...rest } = fields;
  return {
    ...rest,
    ...(divisionId ? { divisionId } : {}),
    ...(districtId ? { districtId } : {}),
    ...(upazilaId ? { upazilaId } : {}),
    ...(placeText ? { placeText } : {}),
  };
}

/** The server's answer as a fill: its hospital id becomes the chosen hospital from its candidates. */
export function fillFromServer(
  fields: Omit<IntakeFields, 'contactPhone'>,
  candidates: readonly ChosenHospital[],
  extractedPhone?: string,
): IntakeFill {
  const { hospitalId, ...rest } = fields;
  const hospital = hospitalId ? candidates.find((h) => h._id === hospitalId) : undefined;
  return {
    ...rest,
    ...(hospital ? { hospital } : {}),
    ...(extractedPhone ? { contactPhone: extractedPhone } : {}),
  };
}

const samePick = (form: RequestForm, by: IntakeNeededBy) =>
  by.mode === 'pick'
    ? form.neededBy === 'pick' && form.pickDate === by.date && form.pickTime === by.time
    : form.neededBy === by.mode;

/** The fill applied to every part the person has not touched; `filled` lists the parts that changed. */
export function applyIntake(
  form: RequestForm,
  fill: IntakeFill,
  touched: ReadonlySet<FillKey>,
): { form: RequestForm; filled: FillKey[] } {
  let next = form;
  const filled: FillKey[] = [];
  const open = (key: FillKey) => !touched.has(key);

  if (fill.bloodGroup && open('bloodGroup') && next.bloodGroup !== fill.bloodGroup) {
    next = { ...next, bloodGroup: fill.bloodGroup };
    filled.push('bloodGroup');
  }
  if (open('component')) {
    const component = fill.component ?? next.component;
    const isDengue = fill.isDengue === true ? true : next.isDengue;
    if (component !== next.component || isDengue !== next.isDengue) {
      next = { ...next, component, isDengue };
      filled.push('component');
    }
  }
  if (fill.units !== undefined && open('units') && next.units !== fill.units) {
    next = { ...next, units: fill.units };
    filled.push('units');
  }
  if (open('place')) {
    if (fill.hospital) {
      if (next.hospital?._id !== fill.hospital._id) {
        next = chooseHospital(next, fill.hospital);
        filled.push('place');
      }
    } else if (fill.districtId || fill.upazilaId || fill.placeText) {
      const area = {
        notInList: true,
        divisionId: fill.divisionId ?? null,
        districtId: fill.districtId ?? null,
        upazilaId: fill.upazilaId ?? null,
        placeText: fill.placeText ?? '',
      };
      const same =
        !next.hospital &&
        next.notInList &&
        next.divisionId === area.divisionId &&
        next.districtId === area.districtId &&
        next.upazilaId === area.upazilaId &&
        next.placeText === area.placeText;
      if (!same) {
        next = { ...chooseHospital(next, null), ...area };
        filled.push('place');
      }
    }
  }
  if (fill.neededBy && open('neededBy') && !samePick(next, fill.neededBy)) {
    const by = fill.neededBy;
    next =
      by.mode === 'pick'
        ? { ...next, neededBy: 'pick', pickDate: by.date, pickTime: by.time }
        : { ...next, neededBy: by.mode };
    filled.push('neededBy');
  }
  if (fill.contactPhone && open('contactPhone')) {
    const contactPhone = nationalPhone(fill.contactPhone);
    if (contactPhone !== next.contactPhone) {
      next = { ...next, contactPhone };
      filled.push('contactPhone');
    }
  }
  return { form: next, filled };
}

/** The required parts still empty: a group, a place (a hospital, or district + thana + place name), a time. */
export function missingIn(form: RequestForm): RequiredIntakeField[] {
  const missing: RequiredIntakeField[] = [];
  if (!form.bloodGroup) missing.push('bloodGroup');
  const area = form.notInList && form.districtId && form.upazilaId && form.placeText.trim() !== '';
  if (!form.hospital && !area) missing.push('place');
  if (!form.neededBy) missing.push('neededBy');
  return missing;
}
