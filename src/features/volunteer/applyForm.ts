/**
 * SCR-V01 · the volunteer application as data: the empty form, the form filled again after a rejection, the area
 * ticks (a thana, or the whole district), the checks before "Send application" and the `volunteers.apply` arguments.
 * Pure, so unit-tested; the server re-runs the same checks from `convex/rules/validation.ts`.
 */
import { checkMotivation, checkShortText, checkTicked, checkVolunteerAreas } from '@convex/rules/validation';

export type ApplyForm = {
  divisionId: string | null;
  districtId: string | null;
  upazilaIds: string[];
  districtIds: string[];
  institution: string;
  motivation: string;
  consent: boolean;
};

/** The area part of the form, shared with SCR-V02 "Edit areas": which division and district are open, and the ticks. */
export type AreaValue = {
  divisionId: string | null;
  districtId: string | null;
  upazilaIds: string[];
  districtIds: string[];
};

export type ApplyField = 'areas' | 'institution' | 'motivation' | 'consent';
export type ApplyErrors = Partial<Record<ApplyField, string>>;

export const emptyApplyForm = (): ApplyForm => ({
  divisionId: null,
  districtId: null,
  upazilaIds: [],
  districtIds: [],
  institution: '',
  motivation: '',
  consent: false,
});

type Area = { _id: string; level: 'district' | 'upazila' };

/** After a rejection the old answers come back; the consent is asked again (it is ticked for this application). */
export function applyFormFrom(previous: {
  areas: readonly Area[];
  institution: string | null;
  motivation: string;
}): ApplyForm {
  return {
    ...emptyApplyForm(),
    upazilaIds: previous.areas.filter((a) => a.level === 'upazila').map((a) => a._id),
    districtIds: previous.areas.filter((a) => a.level === 'district').map((a) => a._id),
    institution: previous.institution ?? '',
    motivation: previous.motivation,
  };
}

const toggled = (ids: readonly string[], id: string, on: boolean) =>
  on ? (ids.includes(id) ? [...ids] : [...ids, id]) : ids.filter((x) => x !== id);

export const tickUpazila = <T extends AreaValue>(form: T, upazilaId: string, on: boolean): T => ({
  ...form,
  upazilaIds: toggled(form.upazilaIds, upazilaId, on),
});

/** "Whole district" covers every thana in it; thanas ticked before stay remembered for when it is unticked. */
export const tickWholeDistrict = <T extends AreaValue>(form: T, districtId: string, on: boolean): T => ({
  ...form,
  districtIds: toggled(form.districtIds, districtId, on),
});

/** Choosing another division or district keeps every area already ticked (they may span several districts). */
export function choosePlace<T extends AreaValue>(form: T, level: 'division' | 'district', id: string): T {
  if (level === 'division') return form.divisionId === id ? form : { ...form, divisionId: id, districtId: null };
  return { ...form, districtId: id };
}

/**
 * The areas listed above the form: whole districts first, then the thanas not already inside a ticked whole district
 * (the server drops those too; they stay ticked underneath for when the whole district is unticked).
 */
export function shownAreas(
  form: Pick<ApplyForm, 'upazilaIds' | 'districtIds'>,
  parentOf: (upazilaId: string) => string | null,
): { id: string; whole: boolean }[] {
  return [
    ...form.districtIds.map((id) => ({ id, whole: true })),
    ...form.upazilaIds.flatMap((id) => {
      const parent = parentOf(id);
      return parent !== null && form.districtIds.includes(parent) ? [] : [{ id, whole: false }];
    }),
  ];
}

export function applyErrors(form: ApplyForm): ApplyErrors {
  const errors: ApplyErrors = {};
  const areas = checkVolunteerAreas(form.upazilaIds, form.districtIds);
  if (!areas.ok) errors.areas = areas.error.messageKey;
  const institution = checkShortText(form.institution, 'institution');
  if (!institution.ok) errors.institution = institution.error.messageKey;
  const motivation = checkMotivation(form.motivation);
  if (!motivation.ok) errors.motivation = motivation.error.messageKey;
  const consent = checkTicked(form.consent);
  if (!consent.ok) errors.consent = consent.error.messageKey;
  return errors;
}

export function toApplyArgs(form: ApplyForm, consentVersion: string) {
  const institution = form.institution.trim();
  return {
    upazilaIds: form.upazilaIds,
    districtIds: form.districtIds,
    ...(institution !== '' ? { institution } : {}),
    motivation: form.motivation.trim(),
    consentVersion,
  };
}
