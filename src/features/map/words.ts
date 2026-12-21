/** The map screens in words (SCR-M11, SCR-D08): every fact on the map also stands in the list next to it. */
import type { api } from '@convex/_generated/api';
import type { FunctionReturnType } from 'convex/server';
import type { TFunction } from 'i18next';

import { formatDhakaDeadline, toBanglaDigits } from '@/lib/dates';
import type { Language } from '@/lib/language';

export type ReadyMap = NonNullable<FunctionReturnType<typeof api.maps.ready>>;
export type ReadyArea = ReadyMap['areas'][number];
export type MapDonor = NonNullable<FunctionReturnType<typeof api.maps.donors>>[number];
export type DonorMap = NonNullable<FunctionReturnType<typeof api.maps.forDonor>>;

export const localDigits = (value: number, language: Language): string =>
  language === 'bn' ? toBanglaDigits(String(value)) : String(value);

/** "12 donors", or "Fewer than 3 donors" when the server gave no number (S-41). */
export function readyWords(count: number | null, fewerThan: number, language: Language, t: TFunction): string {
  if (count === null) return t('map.readyFew', { count: localDigits(fewerThan, language) });
  const words = t('map.readyCount', { count });
  return language === 'bn' ? toBanglaDigits(words) : words;
}

/** A donor who said yes: where they are from, on the way (with the latest position), or arrived. */
export function donorWords(
  donor: MapDonor,
  now: number,
  language: Language,
  t: TFunction,
): { title: string; detail: string | null } {
  const name = donor.firstName;
  const at = (time: number) => formatDhakaDeadline(time, now, language);
  if (donor.trip) {
    const title = t('map.onTheWay', { name });
    const { position } = donor.trip;
    if (!position) return { title, detail: t('map.tripWaiting') };
    if (position.km === null) return { title, detail: t('map.tripSeen', { time: at(position.at) }) };
    return { title, detail: t('map.tripPosition', { km: localDigits(position.km, language), time: at(position.at) }) };
  }
  if (donor.arrivedAt !== null) return { title: t('map.arrived', { name, time: at(donor.arrivedAt) }), detail: null };
  return { title: t('map.donorFrom', { name, area: donor.area.name[language] }), detail: null };
}
