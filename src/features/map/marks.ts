/**
 * What CMP-Map draws (F-409): the hospital or the thana's circle, the number of ready donors per thana, the donors who
 * said yes (by first name, on their thana — or at their latest position during a shared trip), and "you are here".
 * Pure: the same facts as the list, never more.
 */
import { localDigits, type MapDonor, type ReadyArea } from './words';
import type { Point } from './trip';
import type { Language } from '@/lib/language';

export type Mark = Point & {
  key: string;
  /** `area` is a circle around a thana's centre: the family named no listed hospital. */
  kind: 'hospital' | 'area' | 'count' | 'donor' | 'trip' | 'me';
  /** Shown on the mark: a name, or a number in its circle. */
  text: string;
};

type Place = Point & { kind: 'hospital' | 'area'; name: Record<Language, string> };

export const placeMark = (place: Place, language: Language): Mark => ({
  key: 'place',
  kind: place.kind,
  lat: place.lat,
  lng: place.lng,
  text: place.name[language],
});

/** "12" in the circle, or "<3" when the server gave no number (S-41). */
export function countMarks(areas: readonly ReadyArea[], fewerThan: number, language: Language): Mark[] {
  return areas.map(({ placeId, lat, lng, count }) => ({
    key: `count:${placeId}`,
    kind: 'count',
    lat,
    lng,
    text: count === null ? `<${localDigits(fewerThan, language)}` : localDigits(count, language),
  }));
}

/** Donors at the same thana centre share one mark ("Nasrin, Karim"), so no name hides another. */
export function donorMarks(donors: readonly MapDonor[]): Mark[] {
  const marks: Mark[] = [];
  const byArea = new Map<string, Mark>();
  for (const { responseId, firstName, area, trip } of donors) {
    if (trip?.position) {
      const { lat, lng } = trip.position;
      marks.push({ key: `trip:${responseId}`, kind: 'trip', lat, lng, text: firstName });
      continue;
    }
    const key = `donor:${area.lat},${area.lng}`;
    const same = byArea.get(key);
    if (same) same.text = `${same.text}, ${firstName}`;
    else byArea.set(key, { key, kind: 'donor', lat: area.lat, lng: area.lng, text: firstName });
  }
  return [...byArea.values(), ...marks];
}

/** A single place is shown about this far around (degrees; about 2 km). */
const MIN_SPAN = 0.02;

/** The box the map opens with: every mark inside it, never closer than a neighbourhood. */
export function boundsOf(marks: readonly Point[]): { west: number; south: number; east: number; north: number } | null {
  if (marks.length === 0) return null;
  const lats = marks.map((m) => m.lat);
  const lngs = marks.map((m) => m.lng);
  const around = (values: number[]): [number, number] => {
    const low = Math.min(...values);
    const high = Math.max(...values);
    const pad = Math.max(0, MIN_SPAN - (high - low)) / 2;
    return [low - pad, high + pad];
  };
  const [south, north] = around(lats);
  const [west, east] = around(lngs);
  return { west, south, east, north };
}

/** The mark of a donor's row: their own during a trip, else the one they share with others from the same thana. */
export const donorMarkKey = ({ responseId, area, trip }: MapDonor): string =>
  trip?.position ? `trip:${responseId}` : `donor:${area.lat},${area.lng}`;

/** How far the curve bends away from the straight line, as a part of its length. */
const BEND = 0.16;
const STEPS = 32;

/**
 * A gentle curve from a donor on the way to the hospital, as [longitude, latitude] points. A curve, not streets: we
 * don't know which way they take and don't pretend to.
 */
export function curve(from: Point, to: Point): [lng: number, lat: number][] {
  const dLng = to.lng - from.lng;
  const dLat = to.lat - from.lat;
  // The middle, moved sideways; always bending up on the map, whichever way the trip goes.
  const side = dLng >= 0 ? 1 : -1;
  const bend = { lng: (from.lng + to.lng) / 2 - dLat * BEND * side, lat: (from.lat + to.lat) / 2 + dLng * BEND * side };
  return Array.from({ length: STEPS + 1 }, (_, step) => {
    const t = step / STEPS;
    const mix = (a: number, b: number, d: number) => (1 - t) ** 2 * a + 2 * (1 - t) * t * b + t ** 2 * d;
    return [mix(from.lng, bend.lng, to.lng), mix(from.lat, bend.lat, to.lat)];
  });
}

/** A point part of the way from one to the other: `t` 0–1, starting and ending softly. */
export function between(from: Point, to: Point, t: number): Point {
  const part = t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
  return { lat: from.lat + (to.lat - from.lat) * part, lng: from.lng + (to.lng - from.lng) * part };
}

type Line = {
  type: 'Feature';
  properties: Record<string, never>;
  geometry: { type: 'LineString'; coordinates: [lng: number, lat: number][] };
};

/** The curves of everyone on the way to the hospital or thana circle, as map data. */
export function tripLines(marks: readonly Mark[]): { type: 'FeatureCollection'; features: Line[] } {
  const place = marks.find(({ kind }) => kind === 'hospital' || kind === 'area');
  if (!place) return { type: 'FeatureCollection', features: [] };
  return {
    type: 'FeatureCollection',
    features: marks
      .filter(({ kind }) => kind === 'trip')
      .map((trip) => ({
        type: 'Feature',
        properties: {},
        geometry: { type: 'LineString', coordinates: curve(trip, place) },
      })),
  };
}
