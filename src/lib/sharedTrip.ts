/**
 * Signing out ends a trip this device is sharing (F-410): the position must not go on under an account nobody is
 * signed in to here. Small on purpose — it is part of the start-up code; the trip's own code is not.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

/** The device's record of the trip it is sharing (src/features/map/tripStore.ts). */
export const TRIP_KEY = 'udvasito.trip';

let forget: (() => Promise<void>) | null = null;

/** The trip's code, once loaded, says how to stop following this device. Not loaded means nothing is followed. */
export function onSignOut(stop: () => Promise<void>): void {
  forget = stop;
}

/** Before the session ends: stops following, and returns the trip to end on the server, if there is one. */
export async function tripToEnd(): Promise<string | null> {
  const raw = await AsyncStorage.getItem(TRIP_KEY).catch(() => null);
  await forget?.();
  if (!raw) return null;
  await AsyncStorage.removeItem(TRIP_KEY).catch(() => undefined);
  try {
    const { tripId } = JSON.parse(raw) as { tripId?: unknown };
    return typeof tripId === 'string' ? tripId : null;
  } catch {
    return null;
  }
}
