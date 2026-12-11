/**
 * CMP-Map on the web: maplibre-gl with our own look and our own marks (the same components as on Android, put into
 * the map's marker elements). Its code loads when a map screen opens (`MapPanel`). The canvas has the map's name and
 * the keyboard's arrows and +/−; the marks are for the pointer only — every one of them is also a row on the page.
 */
import { LngLatBounds, Map as MapLibre, Marker, setWorkerUrl, type GeoJSONSource } from 'maplibre-gl';
import { useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { fontFamily } from '@/theme/tokens';

import { CLOSE_ZOOM, edgeFor, FLY_MS, GIVE_UP_MS, type MapCanvasProps } from './canvas';
import { mapStyle, MAP_LIMITS, MAX_ZOOM, MIN_ZOOM, TRIPS } from './mapStyle';
import { boundsOf, tripLines, type Mark } from './marks';
import { anchorOf, layerOf, Pin } from './Pins';
import { useGliding } from './useGliding';

// Its helper script, from our own website (specs §7.4 `worker-src 'self'`); `canvas.test.ts` keeps it the library's own.
setWorkerUrl('/map/maplibre-gl-worker-6.22.0.mjs');

const FONT_WAIT_MS = 1_500;
const TILE_WAIT_MS = 5_000;

/** One mark's element on the map, with its picture drawn into it. */
function PinAt({
  map,
  mark,
  index,
  picked,
  still,
  onPress,
}: {
  map: MapLibre;
  mark: Mark;
  index: number;
  picked: boolean;
  still: boolean;
  onPress: () => void;
}) {
  const [element] = useState(() => document.createElement('div'));
  const marker = useRef<Marker | null>(null);
  const { kind, lat, lng } = mark;
  const anchor = anchorOf(kind);

  // First the marker, then its place: both before the browser paints.
  useEffect(() => {
    const added = new Marker({ element, anchor }).setLngLat([0, 0]).addTo(map);
    // A picture for the pointer; the rows are what keyboards and screen readers use.
    element.removeAttribute('aria-label');
    element.removeAttribute('role');
    element.removeAttribute('tabindex');
    element.setAttribute('aria-hidden', 'true');
    marker.current = added;
    return () => {
      marker.current = null;
      added.remove();
    };
  }, [map, element, anchor]);
  useEffect(() => {
    marker.current?.setLngLat([lng, lat]);
  }, [lat, lng, map, element, anchor]);
  useEffect(() => {
    element.style.setProperty('z-index', String(layerOf(kind, picked)));
  }, [element, kind, picked]);

  return createPortal(<Pin mark={mark} picked={picked} index={index} still={still} onPress={onPress} />, element);
}

export function MapCanvas(props: MapCanvasProps) {
  const { marks, language, selected, picks, onSelect, onReady, onFail, still, label, ref } = props;
  const holder = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<MapLibre | null>(null);
  const drawn = useGliding(marks, still);

  // What the map's own events need, always the latest, without starting the map again.
  const latest = useRef({ marks, onReady, onFail, onSelect });
  useEffect(() => {
    latest.current = { marks, onReady, onFail, onSelect };
  });

  useEffect(() => {
    const container = holder.current;
    if (!container) return;
    let made: MapLibre | null = null;
    let over = false;
    // Whether any of the map's own picture has arrived; until then our marks stand on plain ground.
    let pictured = false;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const failUnlessPictured = () => {
      if (!pictured && !over) latest.current.onFail();
    };

    const start = () => {
      if (over) return;
      const box = boundsOf(latest.current.marks);
      try {
        made = new MapLibre({
          container,
          style: mapStyle(language, 'web'),
          ...(box
            ? {
                bounds: [box.west, box.south, box.east, box.north],
                fitBoundsOptions: { padding: edgeFor(container.clientWidth, container.clientHeight) },
              }
            : {}),
          maxBounds: MAP_LIMITS,
          minZoom: MIN_ZOOM,
          maxZoom: MAX_ZOOM,
          attributionControl: false,
          dragRotate: false,
          pitchWithRotate: false,
          touchPitch: false,
          fadeDuration: still ? 0 : 250,
          locale: { 'Map.Title': label },
        });
      } catch {
        // No WebGL in this browser.
        latest.current.onFail();
        return;
      }
      const current = made;
      current.touchZoomRotate.disableRotation();
      current.keyboard.disableRotation();
      current.on('style.load', () => {
        setMap(current);
        latest.current.onReady();
      });
      current.on('sourcedata', (event) => {
        if (event.tile) pictured = true;
      });
      // The list of tiles didn't come: there will be no picture. One tile didn't: the others may.
      current.on('error', (event) => {
        if ('tile' in event && event.tile) timers.push(setTimeout(failUnlessPictured, TILE_WAIT_MS));
        else failUnlessPictured();
      });
      current.on('click', () => latest.current.onSelect(null));
      timers.push(setTimeout(failUnlessPictured, GIVE_UP_MS));
    };

    // Street names are drawn in our own fonts: wait for them, but not long.
    const fonts = [400, 600].map((weight) => document.fonts?.load(`16px ${fontFamily[language][weight as 400 | 600]}`));
    const wait = new Promise((resolve) => timers.push(setTimeout(resolve, FONT_WAIT_MS)));
    void Promise.race([Promise.allSettled(fonts), wait]).then(start);

    return () => {
      over = true;
      timers.forEach(clearTimeout);
      setMap(null);
      made?.remove();
    };
    // The map is made once per language; "reduce motion" and the label are read when it is made.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [language]);

  const lines = JSON.stringify(tripLines(drawn));
  useEffect(() => {
    map?.getSource<GeoJSONSource>(TRIPS)?.setData(JSON.parse(lines) as ReturnType<typeof tripLines>);
  }, [map, lines]);

  const picked = marks.find((mark) => mark.key === selected);
  const { lat, lng } = picked ?? {};
  useEffect(() => {
    if (!map || lat === undefined || lng === undefined) return;
    const zoom = Math.max(map.getZoom(), CLOSE_ZOOM);
    if (still) map.jumpTo({ center: [lng, lat], zoom });
    else map.flyTo({ center: [lng, lat], zoom, duration: FLY_MS });
  }, [map, lat, lng, still, picks]);

  const actions = useMemo(
    () => ({
      zoomIn: () => void map?.zoomIn({ animate: !still }),
      zoomOut: () => void map?.zoomOut({ animate: !still }),
      showAll: () => {
        const box = boundsOf(latest.current.marks);
        if (!map || !box) return;
        const { clientWidth, clientHeight } = map.getContainer();
        map.fitBounds(new LngLatBounds([box.west, box.south, box.east, box.north]), {
          padding: edgeFor(clientWidth, clientHeight),
          animate: !still,
          duration: FLY_MS,
        });
      },
    }),
    [map, still],
  );
  useImperativeHandle(ref, () => actions, [actions]);

  return (
    <>
      <div ref={holder} style={{ position: 'absolute', inset: 0 }} />
      {map
        ? drawn.map((mark, index) => (
            <PinAt
              key={mark.key}
              map={map}
              mark={mark}
              index={index}
              picked={mark.key === selected}
              still={still}
              onPress={() => onSelect(mark.key)}
            />
          ))
        : null}
    </>
  );
}
