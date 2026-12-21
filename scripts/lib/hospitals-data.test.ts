/**
 * Checks the committed hospital list data/hospitals.csv itself (DEP-01): a wrong pin or a rejected row would send a
 * donor to the wrong place, so the file must import whole and match the offline copy in the app.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { distanceKm } from '../../convex/rules/places';
import { PATHS, readHospitals, readPlaces } from './offline-file';
import { toMin } from './places-file';

const root = process.cwd();
const places = readPlaces(root);
const check = readHospitals(root, places);
const byCode = new Map(places.map((p) => [p.code, p]));
const chattogram = places.find((p) => p.level === 'district' && p.nameEn === 'Chattogram')!;

describe('data/hospitals.csv', () => {
  it('imports whole: no rejected row and no mobile number', () => {
    expect(check.rejected).toEqual([]);
    expect(check.warnings).toEqual([]);
  });

  it('has at least 40 active places in Chattogram (DEP-01)', () => {
    expect(check.rows.filter((r) => r.active && r.districtCode === chattogram.code).length).toBeGreaterThanOrEqual(40);
  });

  it('keeps every pin near its thana or upazila', () => {
    for (const r of check.rows) {
      expect(distanceKm(r, byCode.get(r.upazilaCode)!), r.nameEn).toBeLessThan(25);
    }
  });

  it('is the list inside the app (run `npm run import:hospitals -- --check-only` after an edit)', () => {
    const offline: unknown = JSON.parse(readFileSync(path.join(root, PATHS.min), 'utf8'));
    expect(offline).toEqual(JSON.parse(JSON.stringify(toMin(places, check.rows))));
  });
});
