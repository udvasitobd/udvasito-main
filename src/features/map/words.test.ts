import type { Id } from '@convex/_generated/dataModel';
import type { TFunction } from 'i18next';
import { describe, expect, it } from 'vitest';

import bnJson from '@/i18n/bn.map.json';
import enJson from '@/i18n/en.map.json';

import { boundsOf, countMarks, donorMarks, placeMark } from './marks';
import { donorWords, readyWords, type MapDonor } from './words';

/** Enough of i18next for these tests: {{name}} and the `_one` / `_other` plural forms. */
const tFor = (copy: Record<string, string>): TFunction =>
  ((key: string, params: Record<string, string | number> = {}) => {
    const plural = typeof params.count === 'number' ? `${key}_${params.count === 1 ? 'one' : 'other'}` : key;
    return (copy[plural] ?? copy[key] ?? key).replace(/\{\{(\w+)\}\}/g, (_m, name: string) =>
      String(params[name] ?? ''),
    );
  }) as unknown as TFunction;
const en = tFor(enJson);
const bn = tFor(bnJson);

const NOW = Date.UTC(2026, 11, 11, 4, 5); // 10:05 in Dhaka
const area = { name: { en: 'Panchlaish', bn: 'পাঁচলাইশ' }, lat: 22.36, lng: 91.83 };
const donor = (id: string, firstName: string, more: Partial<MapDonor> = {}): MapDonor => ({
  responseId: id as Id<'responses'>,
  firstName,
  area,
  trip: null,
  arrivedAt: null,
  ...more,
});
const onTheWay = donor('r2', 'Karim', { trip: { position: { lat: 22.35, lng: 91.82, at: NOW, km: 1.4 } } });

describe('map words', () => {
  it('the number of ready donors, or "fewer than" without a number', () => {
    expect(readyWords(1, 3, 'en', en)).toBe('1 donor');
    expect(readyWords(12, 3, 'en', en)).toBe('12 donors');
    expect(readyWords(12, 3, 'bn', bn)).toBe('১২ জন রক্তদাতা');
    expect(readyWords(null, 3, 'en', en)).toBe('Fewer than 3 donors');
    expect(readyWords(null, 3, 'bn', bn)).toBe('৩ জনের কম রক্তদাতা');
  });

  it('a donor: from their thana, on the way, arrived', () => {
    expect(donorWords(donor('r1', 'Nasrin'), NOW, 'en', en)).toEqual({
      title: 'Nasrin · from Panchlaish',
      detail: null,
    });
    expect(donorWords(onTheWay, NOW, 'en', en)).toEqual({
      title: 'Karim is on the way',
      detail: '1.4 km from the hospital · 10:05 AM',
    });
    expect(donorWords(donor('r1', 'Nasrin', { trip: { position: null } }), NOW, 'en', en).detail).toBe(
      'Their position will show a little later.',
    );
    const noHospital = { position: { lat: 22.35, lng: 91.82, at: NOW, km: null } };
    expect(donorWords(donor('r1', 'Nasrin', { trip: noHospital }), NOW, 'en', en).detail).toBe(
      'Position from 10:05 AM',
    );
    expect(donorWords(donor('r1', 'Nasrin', { arrivedAt: NOW }), NOW, 'en', en).title).toBe(
      'Nasrin arrived near the hospital · 10:05 AM',
    );
  });
});

describe('map marks', () => {
  it('the place, and a number or "<3" per thana', () => {
    const place = { kind: 'area' as const, name: area.name, lat: 22.36, lng: 91.83 };
    expect(placeMark(place, 'bn')).toMatchObject({ kind: 'area', text: 'পাঁচলাইশ' });
    const thana = { placeId: 'p1' as Id<'places'>, ...area, km: 1 };
    const marks = countMarks(
      [
        { ...thana, count: 12 },
        { ...thana, count: null },
      ],
      3,
      'en',
    );
    expect(marks.map((mark) => mark.text)).toEqual(['12', '<3']);
  });

  it('donors at one centre share a mark; one on the way stands at their position', () => {
    const marks = donorMarks([donor('r1', 'Nasrin'), onTheWay, donor('r3', 'Rahim')]);
    expect(marks).toEqual([
      { key: 'donor:22.36,91.83', kind: 'donor', lat: 22.36, lng: 91.83, text: 'Nasrin, Rahim' },
      { key: 'trip:r2', kind: 'trip', lat: 22.35, lng: 91.82, text: 'Karim' },
    ]);
  });

  it('opens around every mark, never closer than a neighbourhood', () => {
    expect(boundsOf([])).toBeNull();
    const one = boundsOf([{ lat: 22.36, lng: 91.83 }])!;
    expect(one.north - one.south).toBeCloseTo(0.02);
    expect(one.east - one.west).toBeCloseTo(0.02);
    const wide = boundsOf([
      { lat: 22.3, lng: 91.8 },
      { lat: 22.5, lng: 91.9 },
    ]);
    expect(wide).toEqual({ west: 91.8, south: 22.3, east: 91.9, north: 22.5 });
  });
});
