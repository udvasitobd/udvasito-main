/**
 * UDVASITO's own map look (CMP-Map, ADR-012): OpenStreetMap data from OpenFreeMap, drawn in the app's colours with
 * few layers, so our marks stand out and cheap phones draw it smoothly. No style file is fetched: only the tiles.
 * Names are in the reader's language. Pure.
 */
import type {
  ExpressionSpecification,
  LayerSpecification,
  LineLayerSpecification,
  StyleSpecification,
} from 'maplibre-gl';

import type { Language } from '@/lib/language';
import { colors, fontFamily } from '@/theme/tokens';

const SOURCE = 'osm';
/** The curves of donors on the way (`marks.tripLines`): round dots. On Android the canvas adds them itself. */
export const TRIPS = 'trips';
export const TRIP_LINE: Pick<LineLayerSpecification, 'layout' | 'paint'> = {
  layout: { 'line-cap': 'round', 'line-join': 'round' },
  paint: { 'line-color': colors.brand.navy, 'line-width': 5, 'line-dasharray': [0, 1.8] },
};
export const TILES_URL = 'https://tiles.openfreemap.org/planet';
const GLYPHS_URL = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf';

/** Bangladesh with some sea and border around it: the map can't be dragged to the other side of the world. */
export const MAP_LIMITS: [west: number, south: number, east: number, north: number] = [86, 19, 95, 28];
export const MIN_ZOOM = 5;
/** Close enough for a street; positions are rounded to about 100 m, so closer would pretend to know more. */
export const MAX_ZOOM = 16;

const c = colors.map;

/** Line width by zoom: thin far away, wide close by. */
const width = (far: number, near: number): ExpressionSpecification => [
  'interpolate',
  ['exponential', 1.5],
  ['zoom'],
  9,
  far,
  18,
  near,
];

const isClass = (...names: string[]): ExpressionSpecification => ['match', ['get', 'class'], names, true, false];

/** A road is its edge and, on top, its surface. */
function road(id: string, classes: string[], minzoom: number, far: number, near: number, main = false) {
  const base = { type: 'line', source: SOURCE, 'source-layer': 'transportation', minzoom } as const;
  const layout = { 'line-cap': 'round', 'line-join': 'round' } as const;
  const filter = isClass(...classes);
  const edge: LayerSpecification = {
    ...base,
    id: `${id}-edge`,
    filter,
    layout,
    paint: { 'line-color': main ? c.mainRoadEdge : c.roadEdge, 'line-width': width(far + 1, near + 4) },
  };
  const top: LayerSpecification = {
    ...base,
    id,
    filter,
    layout,
    paint: { 'line-color': main ? c.mainRoad : c.road, 'line-width': width(far, near) },
  };
  return { edge, top };
}

type Labels = { name: ExpressionSpecification; font: string[]; strong: string[] };

function labels({ name, font, strong }: Labels): LayerSpecification[] {
  const halo = { 'text-halo-color': c.halo, 'text-halo-width': 1.6 } as const;
  const place = (id: string, classes: string[], minzoom: number, size: [number, number]): LayerSpecification => ({
    id,
    type: 'symbol',
    source: SOURCE,
    'source-layer': 'place',
    minzoom,
    filter: isClass(...classes),
    layout: {
      'text-field': name,
      'text-font': strong,
      'text-size': ['interpolate', ['linear'], ['zoom'], 8, size[0], 14, size[1]],
      'text-max-width': 8,
      'text-padding': 6,
    },
    paint: { 'text-color': c.placeName, ...halo },
  });
  const roadName = (id: string, classes: string[], minzoom: number): LayerSpecification => ({
    id,
    type: 'symbol',
    source: SOURCE,
    'source-layer': 'transportation_name',
    minzoom,
    filter: isClass(...classes),
    layout: {
      'symbol-placement': 'line',
      'text-field': name,
      'text-font': font,
      'text-size': 12,
      'symbol-spacing': 320,
    },
    paint: { 'text-color': c.roadName, ...halo },
  });
  return [
    {
      id: 'water-name',
      type: 'symbol',
      source: SOURCE,
      'source-layer': 'waterway',
      minzoom: 11,
      filter: isClass('river', 'canal'),
      layout: { 'symbol-placement': 'line', 'text-field': name, 'text-font': font, 'text-size': 12 },
      paint: { 'text-color': c.waterName, 'text-halo-color': c.water, 'text-halo-width': 1.2 },
    },
    roadName('road-name-small', ['minor'], 15),
    roadName('road-name-main', ['motorway', 'trunk', 'primary', 'secondary', 'tertiary'], 13),
    place('quarter-name', ['neighbourhood', 'quarter', 'hamlet'], 13.5, [10, 12]),
    place('suburb-name', ['suburb', 'village'], 11, [10, 13]),
    place('town-name', ['town'], 8, [11, 14]),
    place('city-name', ['city'], 5, [13, 18]),
  ];
}

/**
 * The web map draws Bangla letters with our own fonts. The Android map can't join them, so its street and place names
 * are in English; our marks and the rows are the app's own text in either language.
 */
export function mapStyle(language: Language, on: 'web' | 'android'): StyleSpecification {
  const drawsBangla = on === 'web';
  const bangla = language === 'bn' && drawsBangla;
  const name: ExpressionSpecification = bangla
    ? ['coalesce', ['get', 'name:bn'], ['get', 'name'], ['get', 'name:latin']]
    : ['coalesce', ['get', 'name:en'], ['get', 'name:latin'], ['get', 'name']];
  const own = fontFamily[bangla ? 'bn' : 'en'];
  const text: Labels = drawsBangla
    ? { name, font: [own[400], 'sans-serif'], strong: [own[600], 'sans-serif'] }
    : { name, font: ['Noto Sans Regular'], strong: ['Noto Sans Bold'] };

  const roads = [
    road('path', ['path', 'track', 'service'], 14, 0.4, 5),
    road('small-road', ['minor'], 12, 0.6, 12),
    road('road', ['tertiary', 'secondary'], 9, 1, 17),
    road('main-road', ['primary', 'trunk', 'motorway'], 6, 1.6, 22, true),
  ];
  const area = (id: string, layer: string, color: string, filter?: ExpressionSpecification): LayerSpecification => ({
    id,
    type: 'fill',
    source: SOURCE,
    'source-layer': layer,
    ...(filter ? { filter } : {}),
    paint: { 'fill-color': color },
  });

  return {
    version: 8,
    name: 'UDVASITO',
    // The web draws every letter itself (no font files fetched); Android needs ready-made ones.
    ...(drawsBangla ? {} : { glyphs: GLYPHS_URL }),
    sources: {
      [SOURCE]: { type: 'vector', url: TILES_URL },
      ...(on === 'web' ? { [TRIPS]: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } } } : {}),
    },
    layers: [
      { id: 'land', type: 'background', paint: { 'background-color': c.land } },
      area('homes', 'landuse', c.homes, isClass('residential', 'suburb', 'quarter', 'neighbourhood')),
      area('green', 'landcover', c.green, isClass('wood', 'grass', 'wetland')),
      area('park', 'park', c.green),
      area('hospital-grounds', 'landuse', c.hospital, isClass('hospital')),
      area('water', 'water', c.water),
      {
        id: 'river',
        type: 'line',
        source: SOURCE,
        'source-layer': 'waterway',
        paint: { 'line-color': c.water, 'line-width': width(0.8, 8) },
      },
      { ...area('building', 'building', c.building), minzoom: 14 } as LayerSpecification,
      ...roads.map((one) => one.edge),
      ...roads.map((one) => one.top),
      {
        id: 'rail',
        type: 'line',
        source: SOURCE,
        'source-layer': 'transportation',
        minzoom: 11,
        filter: isClass('rail'),
        paint: { 'line-color': c.rail, 'line-width': width(0.8, 3), 'line-dasharray': [3, 2] },
      },
      {
        id: 'district',
        type: 'line',
        source: SOURCE,
        'source-layer': 'boundary',
        filter: ['all', ['<=', ['get', 'admin_level'], 6], ['!=', ['get', 'maritime'], 1]],
        paint: { 'line-color': c.border, 'line-width': 1, 'line-dasharray': [4, 3] },
      },
      ...labels(text),
      ...(on === 'web' ? [{ id: TRIPS, type: 'line', source: TRIPS, ...TRIP_LINE } satisfies LayerSpecification] : []),
    ],
  };
}
