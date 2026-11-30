/**
 * The six Noto faces on the web. They are about 1 MB of downloads, so the first screen never waits for them (gate
 * G2's "max 2 s then system fonts", at 0 s): it shows at once in the system font, the fonts start loading only once it
 * is on screen — its own on-demand code and text included (src/lib/pendingLoads.ts) — so they do not slow down what
 * that screen needs, and the text switches to Noto when all six have arrived (`FontsLoadedContext`).
 * Android: appFonts.ts.
 */
import { NotoSans_400Regular, NotoSans_600SemiBold, NotoSans_700Bold } from '@expo-google-fonts/noto-sans';
import {
  NotoSansBengali_400Regular,
  NotoSansBengali_600SemiBold,
  NotoSansBengali_700Bold,
} from '@expo-google-fonts/noto-sans-bengali';
import { FontDisplay, loadAsync, type FontResource } from 'expo-font';
import { useEffect, useState } from 'react';

import { appFontsLoaded } from './fonts';
import { loadsPending, loadsSettledWithin } from './pendingLoads';

export const FONT_WAIT_MS: number = 0;

/** The longest the fonts wait for that on-demand code and text: a request that hangs must not keep them away. */
const LOADS_WAIT_MAX_MS = 3000;

const FILES = {
  NotoSans_400Regular,
  NotoSans_600SemiBold,
  NotoSans_700Bold,
  NotoSansBengali_400Regular,
  NotoSansBengali_600SemiBold,
  NotoSansBengali_700Bold,
};

const SOURCES: Record<string, FontResource> = Object.fromEntries(
  Object.entries(FILES).map(([face, uri]) => [face, { uri: uri as FontResource['uri'], display: FontDisplay.SWAP }]),
);

/** `[loaded, error]`, as `useFonts`; loading starts when `start` turns true (the first screen is showing). */
export function useAppFonts(start: boolean): [boolean, Error | null] {
  const [loaded, setLoaded] = useState(() => appFontsLoaded());
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    if (!start || loaded) return;
    let live = true;
    let frame = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const waitUntil = Date.now() + LOADS_WAIT_MAX_MS;
    // After the screen has been painted (the next frame, then one task), and again after each on-demand chunk or
    // text it was waiting for has arrived and been painted (for LOADS_WAIT_MAX_MS at most), so the fonts never hold
    // it up.
    const afterPaint = () => {
      frame = requestAnimationFrame(() => {
        timer = setTimeout(() => {
          if (!live) return;
          const left = waitUntil - Date.now();
          if (loadsPending() && left > 0) {
            void loadsSettledWithin(left).then(() => live && afterPaint());
            return;
          }
          loadAsync(SOURCES).then(
            () => live && setLoaded(true),
            (failed: unknown) => live && setError(failed instanceof Error ? failed : new Error(String(failed))),
          );
        }, 0);
      });
    };
    afterPaint();
    return () => {
      live = false;
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, [start, loaded]);

  return [loaded, error];
}
