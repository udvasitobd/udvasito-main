/** The skip link is for the web's Tab key (SkipLink.web.tsx); the Android app has no use for it. */
import type { RefObject } from 'react';
import type { View } from 'react-native';

export type MainArea = { ref?: RefObject<View | null>; id?: string; role?: 'main'; tabIndex?: -1 };

const NONE: MainArea = {};

export function useMainArea(): MainArea {
  return NONE;
}

export function SkipLink(_props: { main: MainArea }) {
  return null;
}
