/**
 * Motion helpers (specs §1.7: animations respect the system "reduce motion" setting).
 * Core React Native `Animated` is used instead of Reanimated, to keep the web's first load small (§7.1).
 */
import { useSyncExternalStore } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

/** The native driver is not available on web (react-native-web animates in JS). */
export const USE_NATIVE_DRIVER = Platform.OS !== 'web';

// One reading and one listener for the whole app, however many pieces move. The web knows at once.
let reduce =
  Platform.OS === 'web' &&
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let started = false;
const listeners = new Set<() => void>();

function set(value: boolean) {
  if (value === reduce) return;
  reduce = value;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  if (!started) {
    started = true;
    AccessibilityInfo.isReduceMotionEnabled().then(set, () => undefined);
    AccessibilityInfo.addEventListener('reduceMotionChanged', set);
  }
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** True while the person has asked the system to reduce motion. */
export function useReduceMotion(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => reduce,
    () => false,
  );
}
