/**
 * Following this device during a shared trip (SCR-D08) on Android: a location service that keeps going with the screen
 * off or another app open, shown as a notice that can't be swiped away while it runs (Q-096). It is started only from
 * the open app, after the donor's "Share my trip", so no "all the time" location permission is needed.
 *
 * Positions go to `tripStore.onPoint` through the task in `tripTask.native.ts`, also when Android restarted the app's
 * code for it; nothing is stored here.
 */
import * as Location from 'expo-location';

import { colors } from '@/theme/tokens';

import type { Point } from './trip';

/** Following goes on when the person leaves the screen; the trip's end, or "Stop sharing", stops it. */
export const STOPS_WITH_SCREEN: boolean = false;

/** The task's name; Android keeps it while the service runs. */
export const TRIP_TASK = 'udvasito-trip';

/** Looked at this often; `tripStep` decides what is sent. */
const LOOK_EVERY_MS = 5_000;

// A stop while the service is still starting: the one that started late is stopped at once.
let wanted = 0;

const running = () => Location.hasStartedLocationUpdatesAsync(TRIP_TASK).catch(() => false);

export async function startWatch(
  _onPoint: (point: Point) => void,
  notice: { title: string; body: string },
): Promise<void> {
  wanted += 1;
  const mine = wanted;
  if (await running()) return;
  await Location.startLocationUpdatesAsync(TRIP_TASK, {
    accuracy: Location.Accuracy.High,
    timeInterval: LOOK_EVERY_MS,
    distanceInterval: 0,
    foregroundService: {
      notificationTitle: notice.title,
      notificationBody: notice.body,
      notificationColor: colors.brand.primary,
      // Closing the app from the recent apps doesn't end the trip; its time limit, arriving or "Stop sharing" do.
      killServiceOnDestroy: false,
    },
  });
  if (mine !== wanted) await stopWatch();
}

export async function stopWatch(): Promise<void> {
  wanted += 1;
  if (await running()) await Location.stopLocationUpdatesAsync(TRIP_TASK);
}
