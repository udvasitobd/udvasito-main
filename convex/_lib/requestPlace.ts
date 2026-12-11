/**
 * Where a request is, in words, for donors (NTF-01, the inbox, SCR-D04): the hospital's name in each language, else
 * the place the requester typed, else the thana — plus the thana as the area. Typed text is free text, so any phone
 * number in it is masked before it can reach a lock screen or a donor's list (P-13, CLAUDE.md rule 3).
 */
import { scrubText } from '../../src/lib/scrub';
import type { Doc } from '../_generated/dataModel';
import type { QueryCtx } from '../_generated/server';
import type { Language } from './alertText';

export type Named = Record<Language, string>;

/**
 * Where a request is on a map (F-409): the listed hospital's own point, else the thana's centre — never the point a
 * person may have picked for a place that is not on our list. `name` is as in `requestPlaceNames`.
 */
export async function requestPoint(
  ctx: Pick<QueryCtx, 'db'>,
  request: Doc<'requests'>,
): Promise<{ kind: 'hospital' | 'area'; name: Named; area: Named; lat: number; lng: number }> {
  const [hospital, thana, { place: name, area }] = await Promise.all([
    request.hospitalId ? ctx.db.get(request.hospitalId) : null,
    ctx.db.get(request.upazilaId),
    requestPlaceNames(ctx, request),
  ]);
  const point = hospital ?? thana ?? { lat: request.approxLat, lng: request.approxLng };
  return { kind: hospital ? 'hospital' : 'area', name, area, lat: point.lat, lng: point.lng };
}

export async function requestPlaceNames(
  ctx: Pick<QueryCtx, 'db'>,
  request: Doc<'requests'>,
): Promise<{ place: Named; area: Named }> {
  const [hospital, thana] = await Promise.all([
    request.hospitalId ? ctx.db.get(request.hospitalId) : null,
    ctx.db.get(request.upazilaId),
  ]);
  const area = { en: thana?.nameEn ?? '', bn: thana?.nameBn ?? '' };
  if (hospital) return { place: { en: hospital.nameEn, bn: hospital.nameBn }, area };
  if (request.placeText) {
    const typed = scrubText(request.placeText);
    return { place: { en: typed, bn: typed }, area };
  }
  return { place: area, area };
}
