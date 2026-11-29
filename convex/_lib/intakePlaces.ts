/**
 * Districts and thanas for the intake parser on the server, from the bundled `src/data/places.min.json` — the file
 * `seed-places` loads into the `places` table. Reading names from the bundle instead of the table keeps every intake
 * call from reading ~600 place rows (with their neighbour lists) against the free plan's bandwidth. Matches come back
 * as place codes; `ai/usage.placeIds` turns the few that matched into ids (`by_code`).
 */
import placesFile from '../../src/data/places.min.json';
import type { IntakeDistrict, IntakeUpazila } from '../rules/intakeParser';

type MinPlace = { c: string; l: 'v' | 'd' | 'u'; p?: string; en: string; bn: string };

const places = (placesFile as unknown as { places: MinPlace[] }).places;

/** `_id` and `divisionId` are place codes. */
export const INTAKE_DISTRICTS: readonly IntakeDistrict[] = places
  .filter((p) => p.l === 'd')
  .map((p) => ({ _id: p.c, nameEn: p.en, nameBn: p.bn, divisionId: p.p ?? '' }));

/** `_id` and `districtId` are place codes. */
export const INTAKE_UPAZILAS: readonly IntakeUpazila[] = places
  .filter((p) => p.l === 'u')
  .map((p) => ({ _id: p.c, nameEn: p.en, nameBn: p.bn, districtId: p.p ?? '' }));
