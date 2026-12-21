/**
 * The fields the intake evaluation scores (roadmap §5.6 DEP-09) — pure TypeScript, no Convex imports. Shared by the
 * rules-only run on the developer's computer (`scripts/intake-eval.ts`) and the run with AI on a test deployment
 * (`ai/evalIntake.run`), so both score exactly the same thing. Only the six scored fields leave the parser result: the
 * contact number and the place fields are never returned.
 */
import type { IntakeFields } from './intakeParser';

/** The scored fields; the hospital is its English name from the list. */
export type EvalFound = {
  bloodGroup?: IntakeFields['bloodGroup'];
  component?: IntakeFields['component'];
  units?: number;
  isDengue?: boolean;
  hospital?: string;
  neededBy?: IntakeFields['neededBy'];
};

/** The scored fields of a parser (or merged AI) result; a hospital id the list does not know is left out. */
export function evalFound(fields: IntakeFields, hospitalName: ReadonlyMap<string, string>): EvalFound {
  const { bloodGroup, component, units, isDengue, hospitalId, neededBy } = fields;
  const hospital = hospitalId !== undefined ? hospitalName.get(hospitalId) : undefined;
  return {
    ...(bloodGroup !== undefined ? { bloodGroup } : {}),
    ...(component !== undefined ? { component } : {}),
    ...(units !== undefined ? { units } : {}),
    ...(isDengue !== undefined ? { isDengue } : {}),
    ...(hospital !== undefined ? { hospital } : {}),
    ...(neededBy !== undefined ? { neededBy } : {}),
  };
}
