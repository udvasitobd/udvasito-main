/** What both map canvases (`MapCanvas.web.tsx`: maplibre-gl; `MapCanvas.tsx`: MapLibre on Android) take and can do. */
import { useCallback, useState, type Ref } from 'react';

import type { Language } from '@/lib/language';

import type { Mark } from './marks';

export type MapHandle = {
  zoomIn: () => void;
  zoomOut: () => void;
  /** Back to the view with every mark in it. */
  showAll: () => void;
};

export type MapCanvasProps = {
  marks: readonly Mark[];
  language: Language;
  /** The mark the reader picked, here or in the rows; the map moves to it, each time it is picked (`picks`). */
  selected: string | null;
  picks: number;
  onSelect: (key: string | null) => void;
  /** The picture is on screen. */
  onReady: () => void;
  /** No picture: offline, the map service down, or a browser without WebGL. */
  onFail: () => void;
  /** "Reduce motion" is on: the map jumps instead of flying. */
  still: boolean;
  label: string;
  ref: Ref<MapHandle>;
};

/** The picked mark, shared by the map and the rows. Picking the same one again moves the map back to it. */
export function usePicking(): { selected: string | null; picks: number; pick: (key: string | null) => void } {
  const [{ selected, picks }, set] = useState<{ selected: string | null; picks: number }>({ selected: null, picks: 0 });
  const pick = useCallback((key: string | null) => set((was) => ({ selected: key, picks: was.picks + 1 })), []);
  return { selected, picks, pick };
}

/**
 * Room around the marks, so none sits under the buttons, the credit or the rows' rounded edge — less on a small map,
 * which would otherwise zoom far out.
 */
export function edgeFor(width: number, height: number): { top: number; right: number; bottom: number; left: number } {
  const part = (most: number, of: number, share: number) => Math.round(Math.min(most, of * share));
  return {
    top: part(64, height, 0.18),
    right: part(76, width, 0.22),
    bottom: part(64, height, 0.18),
    left: part(40, width, 0.1),
  };
}
/** Moving to one picked mark zooms in at least this far. */
export const CLOSE_ZOOM = 13;
export const FLY_MS = 900;
/** Nothing drawn after this long means there is no map to show. */
export const GIVE_UP_MS = 20_000;
