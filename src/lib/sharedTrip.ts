/**
 * Signing out ends a trip this device is sharing (F-410): the position must not go on under an account nobody is
 * signed in to here. Small on purpose — the trip's own code loads only when there is one.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

/** The device's record of the trip it is sharing (src/features/map/tripStore.ts). */
export const TRIP_KEY = 'udvasito.trip';

/** Before the session ends: stops following and returns the trip to end on the server, if there is one. */
export async function tripToEnd(): Promise<string | null> {
  const raw = await AsyncStorage.getItem(TRIP_KEY).catch(() => null);
  if (!raw) return null;
  const { forgetTrip } = await import('@/features/map/tripStore');
  await forgetTrip();
  try {
    const { tripId } = JSON.parse(raw) as { tripId?: unknown };
    return typeof tripId === 'string' ? tripId : null;
  } catch {
    return null;
  }
}
