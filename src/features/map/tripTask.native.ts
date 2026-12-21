/**
 * The work Android's location service hands to the app (`tripWatch.native.ts`). It is defined when the app's code
 * starts (`index.ts`), because Android can start the code for it alone, with no screen, after the app was closed.
 */
import type { LocationObject } from 'expo-location';
import * as TaskManager from 'expo-task-manager';

import { onPoint } from './tripStore';
import { TRIP_TASK } from './tripWatch.native';

TaskManager.defineTask<{ locations?: LocationObject[] }>(TRIP_TASK, async ({ data, error }) => {
  // An error (location switched off) sends nothing; the trip ends by itself at its time limit.
  if (error) return;
  const latest = data?.locations?.at(-1);
  if (latest) await onPoint({ lat: latest.coords.latitude, lng: latest.coords.longitude });
});
