/**
 * Following this device during a shared trip (SCR-D08), while the app or page is open: the web's way. Positions go to
 * `onPoint` only; nothing is stored here.
 */
import type { LocationSubscription } from 'expo-location';

import type { Point } from './trip';

/** Whether following stops when the person leaves the screen (`trip.keepOpen` says so). */
export const STOPS_WITH_SCREEN: boolean = true;

/** Looked at this often; `tripStep` decides what is sent. */
const LOOK_EVERY_MS = 5_000;

let subscription: LocationSubscription | null = null;
// A stop while the watch is still starting: the one that started late is removed at once.
let wanted = 0;

export async function startWatch(
  onPoint: (point: Point) => void,
  _notice: { title: string; body: string },
): Promise<void> {
  if (subscription) return;
  wanted += 1;
  const mine = wanted;
  const Location = await import('expo-location');
  const started = await Location.watchPositionAsync(
    { accuracy: Location.Accuracy.High, timeInterval: LOOK_EVERY_MS, distanceInterval: 0 },
    ({ coords }) => onPoint({ lat: coords.latitude, lng: coords.longitude }),
  );
  if (mine === wanted && !subscription) subscription = started;
  else started.remove();
}

export async function stopWatch(): Promise<void> {
  wanted += 1;
  subscription?.remove();
  subscription = null;
}
