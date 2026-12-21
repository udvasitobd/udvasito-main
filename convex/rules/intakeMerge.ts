/**
 * AI intake output → form fields (specs §6.10, PRD §6.1) — pure TypeScript, no Convex imports.
 *
 * - The AI's JSON is checked field by field; anything outside the schema is dropped, and a reply that is not an
 *   object is no reply.
 * - Rules first (Q-052 #4): the AI only fills a field the rules parser left empty, never overwrites one. Every field
 *   it fills is listed in `aiFields`, so the form marks it "AI suggested".
 * - A hospital or area the AI names is looked up in the same lists as the rules parser uses; a hospital that is not
 *   in the list becomes the suggested place name (the form's "not in the list" path).
 */
import {
  findArea,
  findHospitals,
  missingOf,
  pickOf,
  type IntakeFields,
  type IntakeNeededBy,
  type IntakeRefData,
  type IntakeResult,
} from './intakeParser';
import {
  NEEDED_BY_GRACE_MS,
  NEEDED_BY_MAX_DAYS,
  PLACE_TEXT_MAX,
  PLACE_TEXT_MIN,
  UNITS_MAX,
  UNITS_MIN,
  dhakaDateTime,
  type Component,
  type RequestGroup,
} from './request';
import { DAY_MS, dhakaDate } from './time';

export type AiIntake = {
  bloodGroup: Exclude<RequestGroup, 'not_sure'> | null;
  component: Component | null;
  isDengue: boolean | null;
  units: number | null;
  hospitalName: string | null;
  area: string | null;
  neededBy: { kind: 'now' | 'today' | 'tomorrow' | 'datetime' | null; isoDateTime: string | null };
};

const GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'any'] as const;
const KINDS = ['now', 'today', 'tomorrow', 'datetime'] as const;
/** Longer is not a hospital or an area name. */
const NAME_MAX = 120;

const oneOf = <T extends string>(values: readonly T[], value: unknown): T | null =>
  typeof value === 'string' && (values as readonly string[]).includes(value) ? (value as T) : null;

const shortText = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  const text = value.trim().replace(/\s+/g, ' ');
  return text === '' || [...text].length > NAME_MAX ? null : text;
};

/** The AI's reply, checked against the intake schema; null when it is not a JSON object. */
export function readAiIntake(raw: string): AiIntake | null {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return null;
  const o = data as Record<string, unknown>;
  const neededBy = typeof o.neededBy === 'object' && o.neededBy !== null ? (o.neededBy as Record<string, unknown>) : {};
  const units = typeof o.units === 'number' && Number.isInteger(o.units) ? o.units : null;
  return {
    bloodGroup: oneOf(GROUPS, o.bloodGroup),
    component: oneOf(['whole_blood', 'platelets'] as const, o.component),
    isDengue: typeof o.isDengue === 'boolean' ? o.isDengue : null,
    units: units !== null && units >= UNITS_MIN && units <= UNITS_MAX ? units : null,
    hospitalName: shortText(o.hospitalName),
    area: shortText(o.area),
    neededBy: {
      kind: oneOf(KINDS, neededBy.kind),
      isoDateTime: typeof neededBy.isoDateTime === 'string' ? neededBy.isoDateTime.trim() : null,
    },
  };
}

const ISO = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/;

/**
 * The AI's "datetime": Dhaka time unless it carries an offset. A time already past today means Now; another past
 * day, or more than 30 days ahead (VAL-08), means nothing.
 */
export function aiDateTime(iso: string, now: number): IntakeNeededBy | null {
  const match = ISO.exec(iso);
  if (!match) return null;
  const [, date, hours, minutes, offset] = match;
  const timestamp = offset
    ? Date.parse(
        `${date}T${hours}:${minutes}:00${offset === 'Z' ? 'Z' : offset.replace(/^([+-]\d{2}):?(\d{2})$/, '$1:$2')}`,
      )
    : dhakaDateTime(date!, `${hours}:${minutes}`);
  if (timestamp === null || !Number.isFinite(timestamp)) return null;
  if (timestamp < now - NEEDED_BY_GRACE_MS) return dhakaDate(timestamp) === dhakaDate(now) ? { mode: 'now' } : null;
  return timestamp > now + NEEDED_BY_MAX_DAYS * DAY_MS ? null : pickOf(timestamp);
}

function aiNeededBy(neededBy: AiIntake['neededBy'], now: number): IntakeNeededBy | null {
  if (neededBy.kind === 'now' || neededBy.kind === 'today' || neededBy.kind === 'tomorrow')
    return { mode: neededBy.kind };
  if (neededBy.kind === 'datetime' && neededBy.isoDateTime) return aiDateTime(neededBy.isoDateTime, now);
  return null;
}

export type MergedIntake = IntakeResult & { aiFields: (keyof IntakeFields)[] };

export function mergeAiIntake(rules: IntakeResult, ai: AiIntake, refData: IntakeRefData, now: number): MergedIntake {
  const fields: IntakeFields = { ...rules.fields };
  const aiFields: (keyof IntakeFields)[] = [];
  const fill = <K extends keyof IntakeFields>(key: K, value: IntakeFields[K] | null | undefined) => {
    if (value === null || value === undefined || fields[key] !== undefined) return;
    fields[key] = value;
    aiFields.push(key);
  };

  fill('bloodGroup', ai.bloodGroup);
  if (ai.isDengue === true) fill('isDengue', true);
  fill('component', ai.component ?? (fields.isDengue ? 'platelets' : null));
  fill('units', ai.units);
  fill('neededBy', aiNeededBy(ai.neededBy, now));

  let hospitalCandidates = rules.hospitalCandidates;
  if (fields.hospitalId === undefined && fields.upazilaId === undefined) {
    const named = ai.hospitalName ? findHospitals(ai.hospitalName, refData) : [];
    // The AI's name can settle a choice the message left open ("Metro" → "Metro Clinic North"), never replace it.
    if (hospitalCandidates.length === 0) hospitalCandidates = named;
    else if (hospitalCandidates.some((id) => named.includes(id))) {
      hospitalCandidates = hospitalCandidates.filter((id) => named.includes(id));
    }
    if (hospitalCandidates.length === 1) fill('hospitalId', hospitalCandidates[0]);
    if (fields.hospitalId === undefined && hospitalCandidates.length === 0) {
      const found = ai.area ? findArea(ai.area, refData) : {};
      // An area in another district than the message names is no help.
      const area = fields.districtId === undefined || found.districtId === fields.districtId ? found : {};
      fill('divisionId', area.divisionId);
      fill('districtId', area.districtId);
      fill('upazilaId', area.upazilaId);
      // A hospital not in the list is the place's name (VAL-07: 3–80); otherwise the thana's.
      const hospitalName = ai.hospitalName ?? '';
      const length = [...hospitalName].length;
      fill('placeText', length >= PLACE_TEXT_MIN && length <= PLACE_TEXT_MAX ? hospitalName : area.placeText);
    }
  }

  return { fields, confidence: rules.confidence, missing: missingOf(fields), hospitalCandidates, aiFields };
}
