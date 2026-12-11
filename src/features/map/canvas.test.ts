import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { edgeFor } from './canvas';
import { mapStyle, MAP_LIMITS, TRIPS } from './mapStyle';
import { between, curve, donorMarkKey, tripLines, type Mark } from './marks';
import { glideStep } from './useGliding';
import type { MapDonor } from './words';

const hospital: Mark = { key: 'place', kind: 'hospital', lat: 22.36, lng: 91.83, text: 'CMCH' };
const onTheWay: Mark = { key: 'trip:r1', kind: 'trip', lat: 22.33, lng: 91.81, text: 'Karim' };

describe('mapStyle', () => {
  const layerIds = (style: ReturnType<typeof mapStyle>) => style.layers.map(({ id }) => id);
  const names = (style: ReturnType<typeof mapStyle>) =>
    style.layers.flatMap((layer) => (layer.type === 'symbol' ? [JSON.stringify(layer.layout?.['text-field'])] : []));

  it("draws names in the reader's language on the web, with our own fonts and no font downloads", () => {
    const bn = mapStyle('bn', 'web');
    expect(bn.glyphs).toBeUndefined();
    expect(names(bn).every((name) => name.startsWith('["coalesce",["get","name:bn"]'))).toBe(true);
    expect(names(mapStyle('en', 'web')).every((name) => name.startsWith('["coalesce",["get","name:en"]'))).toBe(true);
  });

  it("has English names on Android, whose map can't join Bangla letters, with the fonts it needs", () => {
    const android = mapStyle('bn', 'android');
    expect(android.glyphs).toMatch(/^https:\/\/tiles\.openfreemap\.org\/fonts\//);
    expect(names(android).every((name) => name.startsWith('["coalesce",["get","name:en"]'))).toBe(true);
  });

  it('has the trip line on the web only: the Android map adds its own', () => {
    expect(layerIds(mapStyle('en', 'web'))).toContain(TRIPS);
    expect(mapStyle('en', 'web').sources[TRIPS]).toBeDefined();
    expect(layerIds(mapStyle('en', 'android'))).not.toContain(TRIPS);
    expect(mapStyle('en', 'android').sources[TRIPS]).toBeUndefined();
  });

  it("fetches only OpenFreeMap tiles, which the site's security rules allow", () => {
    const style = mapStyle('en', 'web');
    const urls = Object.values(style.sources).flatMap((source) => ('url' in source && source.url ? [source.url] : []));
    expect(urls).toEqual(['https://tiles.openfreemap.org/planet']);
    const headers = readFileSync(join(process.cwd(), 'public/_headers'), 'utf8');
    expect(headers).toContain('https://tiles.openfreemap.org');
  });

  it('keeps every layer id unique and the map around Bangladesh', () => {
    const ids = layerIds(mapStyle('bn', 'web'));
    expect(new Set(ids).size).toBe(ids.length);
    const [west, south, east, north] = MAP_LIMITS;
    expect(west < 88 && east > 92.7 && south < 20.6 && north > 26.7).toBe(true);
  });
});

describe('the web map helper script', () => {
  it("is the library's own, of the same version, at the address the map asks for", () => {
    const version = (
      JSON.parse(readFileSync(join(process.cwd(), 'node_modules/maplibre-gl/package.json'), 'utf8')) as {
        version: string;
      }
    ).version;
    expect(readdirSync(join(process.cwd(), 'public/map'))).toEqual([`maplibre-gl-worker-${version}.mjs`]);
    const ours = readFileSync(join(process.cwd(), `public/map/maplibre-gl-worker-${version}.mjs`), 'utf8');
    const theirs = readFileSync(join(process.cwd(), 'node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs'), 'utf8');
    expect(ours.trim()).toBe(theirs.replace(/\n\/\/# sourceMappingURL=\S+\s*$/, '').trim());
    const canvas = readFileSync(join(process.cwd(), 'src/features/map/MapCanvas.web.tsx'), 'utf8');
    expect(canvas).toContain(`setWorkerUrl('/map/maplibre-gl-worker-${version}.mjs')`);
  });
});

describe('curve', () => {
  it('runs from the donor to the hospital, bending to one side', () => {
    const points = curve(onTheWay, hospital);
    expect(points).toHaveLength(33);
    expect(points[0]).toEqual([onTheWay.lng, onTheWay.lat]);
    expect(points.at(-1)?.[0]).toBeCloseTo(hospital.lng, 10);
    expect(points.at(-1)?.[1]).toBeCloseTo(hospital.lat, 10);
    // The middle is off the straight line.
    const [lng, lat] = points[16] ?? [0, 0];
    expect(
      Math.abs(lng - (onTheWay.lng + hospital.lng) / 2) + Math.abs(lat - (onTheWay.lat + hospital.lat) / 2),
    ).toBeGreaterThan(0.001);
  });

  it('stays on the spot when both ends are the same', () => {
    for (const [lng, lat] of curve(hospital, hospital)) {
      expect(lng).toBeCloseTo(hospital.lng, 10);
      expect(lat).toBeCloseTo(hospital.lat, 10);
    }
  });
});

describe('between', () => {
  it('starts, ends and stays at the ends outside 0–1', () => {
    expect(between(onTheWay, hospital, 0)).toEqual({ lat: onTheWay.lat, lng: onTheWay.lng });
    expect(between(onTheWay, hospital, -1)).toEqual({ lat: onTheWay.lat, lng: onTheWay.lng });
    expect(between(onTheWay, hospital, 1)).toEqual({ lat: hospital.lat, lng: hospital.lng });
    expect(between(onTheWay, hospital, 2)).toEqual({ lat: hospital.lat, lng: hospital.lng });
  });

  it('is halfway at half, and moves softly at the start', () => {
    const half = between(onTheWay, hospital, 0.5);
    expect(half.lat).toBeCloseTo((onTheWay.lat + hospital.lat) / 2, 10);
    const early = between(onTheWay, hospital, 0.1);
    expect((early.lat - onTheWay.lat) / (hospital.lat - onTheWay.lat)).toBeLessThan(0.1);
  });
});

describe('tripLines', () => {
  it('draws one line per donor on the way, to the hospital or the thana circle', () => {
    const lines = tripLines([
      hospital,
      onTheWay,
      { ...onTheWay, key: 'trip:r2', lat: 22.3 },
      { ...onTheWay, key: 'd', kind: 'donor' },
    ]);
    expect(lines.features).toHaveLength(2);
    expect(lines.features[0]?.geometry.coordinates.at(-1)?.[1]).toBeCloseTo(hospital.lat, 10);
    const area: Mark = { ...hospital, kind: 'area' };
    expect(tripLines([area, onTheWay]).features).toHaveLength(1);
  });

  it('draws none without a place', () => {
    expect(tripLines([onTheWay]).features).toEqual([]);
  });
});

describe('donorMarkKey', () => {
  const donor = (trip: MapDonor['trip']): MapDonor =>
    ({ responseId: 'r1', area: { lat: 22.35, lng: 91.82 }, trip }) as unknown as MapDonor;

  it("is the donor's own mark during a trip with a position, else their thana's", () => {
    expect(donorMarkKey(donor({ position: { lat: 1, lng: 2 } } as MapDonor['trip']))).toBe('trip:r1');
    expect(donorMarkKey(donor(null))).toBe('donor:22.35,91.82');
    expect(donorMarkKey(donor({ position: null } as MapDonor['trip']))).toBe('donor:22.35,91.82');
  });
});

describe('glideStep', () => {
  const from = { a: { lat: 22.3, lng: 91.8 } };

  it('glides a short move and lands on the new place', () => {
    const to = { a: { lat: 22.31, lng: 91.8 } };
    expect(glideStep(from, to, 0)).toEqual(from);
    expect(glideStep(from, to, 0.5).a?.lat).toBeCloseTo(22.305, 10);
    expect(glideStep(from, to, 1)).toEqual(to);
  });

  it('jumps for a new mark or a move longer than 5 km', () => {
    const far = { a: { lat: 22.5, lng: 91.8 } };
    expect(glideStep(from, far, 0.5)).toEqual(far);
    const fresh = { b: { lat: 22.4, lng: 91.9 } };
    expect(glideStep(from, fresh, 0.2)).toEqual(fresh);
  });
});

describe('edgeFor', () => {
  it('leaves room for the buttons on a roomy map', () => {
    expect(edgeFor(1000, 800)).toEqual({ top: 64, right: 76, bottom: 64, left: 40 });
  });

  it("leaves less on a small map, so it doesn't zoom far out", () => {
    const edge = edgeFor(200, 200);
    expect(edge.top + edge.bottom).toBeLessThan(100);
    expect(edge.left + edge.right).toBeLessThan(100);
  });
});
