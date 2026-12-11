/**
 * CMP-Map on Android: MapLibre with our own look and our own marks (the same components as on the web). The marks are
 * for the finger only — every one of them is also a row on the page.
 */
import {
  Camera,
  GeoJSONSource,
  Layer,
  Map,
  Marker,
  type CameraRef,
  type MapRef,
} from '@maplibre/maplibre-react-native';
import { useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';

import { CLOSE_ZOOM, edgeFor, FLY_MS, GIVE_UP_MS, type MapCanvasProps } from './canvas';
import { mapStyle, MAP_LIMITS, MAX_ZOOM, MIN_ZOOM, TRIP_LINE, TRIPS } from './mapStyle';
import { boundsOf, tripLines } from './marks';
import { anchorOf, layerOf, Pin } from './Pins';
import { useGliding } from './useGliding';

const ZOOM_MS = 250;

export function MapCanvas(props: MapCanvasProps) {
  const { marks, language, selected, picks, onSelect, onReady, onFail, still, label, ref } = props;
  const map = useRef<MapRef>(null);
  const camera = useRef<CameraRef>(null);
  const drawn = useGliding(marks, still);
  const [ready, setReady] = useState(false);
  const [pictured, setPictured] = useState(false);
  const style = useMemo(() => mapStyle(language, 'android'), [language]);
  // Where the map opens: the marks of that moment. Later ones don't pull the map away from the reader.
  const [opening] = useState(() => boundsOf(marks));
  // The map's size: known after the first layout, and only then is the map drawn.
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);

  // The latest `onFail`, so a new one from the screen doesn't start the wait again.
  const fail = useRef(onFail);
  useEffect(() => {
    fail.current = onFail;
  });
  useEffect(() => {
    if (pictured) return;
    const giveUp = setTimeout(() => fail.current(), GIVE_UP_MS);
    return () => clearTimeout(giveUp);
  }, [pictured]);

  const picked = marks.find((mark) => mark.key === selected);
  const { lat, lng } = picked ?? {};
  useEffect(() => {
    if (!ready || lat === undefined || lng === undefined) return;
    void (async () => {
      const zoom = Math.max((await map.current?.getZoom()) ?? 0, CLOSE_ZOOM);
      camera.current?.flyTo({ center: [lng, lat], zoom, duration: still ? 0 : FLY_MS });
    })().catch(() => undefined);
  }, [ready, lat, lng, still, picks]);

  useImperativeHandle(ref, () => {
    const zoomBy = async (step: number) => {
      const zoom = await map.current?.getZoom();
      if (zoom === undefined) return;
      const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom + step));
      camera.current?.zoomTo(next, { duration: still ? 0 : ZOOM_MS });
    };
    return {
      zoomIn: () => void zoomBy(1).catch(() => undefined),
      zoomOut: () => void zoomBy(-1).catch(() => undefined),
      showAll: () => {
        const box = boundsOf(marks);
        if (!box) return;
        camera.current?.fitBounds([box.west, box.south, box.east, box.north], {
          padding: edgeFor(size?.width ?? 0, size?.height ?? 0),
          duration: still ? 0 : FLY_MS,
        });
      },
    };
  }, [marks, still, size]);

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      style={{ flex: 1 }}
      onLayout={({ nativeEvent }) => setSize((was) => was ?? nativeEvent.layout)}
    >
      {size ? (
        <Map
          ref={map}
          mapStyle={style as never}
          logo={false}
          attribution={false}
          compass={false}
          touchRotate={false}
          touchPitch={false}
          // Drawn with the rest of the screen: no black flash when the page opens or the rows slide over it.
          androidView="texture"
          onPress={() => onSelect(null)}
          onDidFinishLoadingStyle={() => {
            setReady(true);
            onReady();
          }}
          onDidFinishLoadingMap={() => setPictured(true)}
          onDidFailLoadingMap={() => {
            if (!pictured) onFail();
          }}
        >
          <Camera
            ref={camera}
            minZoom={MIN_ZOOM}
            maxZoom={MAX_ZOOM}
            maxBounds={MAP_LIMITS}
            {...(opening
              ? {
                  initialViewState: {
                    bounds: [opening.west, opening.south, opening.east, opening.north],
                    padding: edgeFor(size.width, size.height),
                  },
                }
              : {})}
          />
          <GeoJSONSource id={TRIPS} data={tripLines(drawn)}>
            <Layer id={TRIPS} type="line" layout={TRIP_LINE.layout as never} paint={TRIP_LINE.paint as never} />
          </GeoJSONSource>
          {drawn.map((mark, index) => {
            const isPicked = mark.key === selected;
            return (
              <Marker
                key={mark.key}
                id={mark.key}
                lngLat={[mark.lng, mark.lat]}
                anchor={anchorOf(mark.kind)}
                style={{ zIndex: layerOf(mark.kind, isPicked) }}
              >
                <Pin mark={mark} picked={isPicked} index={index} still={still} onPress={() => onSelect(mark.key)} />
              </Marker>
            );
          })}
        </Map>
      ) : null}
    </View>
  );
}
