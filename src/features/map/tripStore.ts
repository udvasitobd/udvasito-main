/**
 * The trip this device is sharing (F-410, SCR-D08): its record (kept on the device, removed when the trip ends) and
 * the one place that sends positions. Sending goes over HTTPS, not the live connection: that would hold a position
 * back while offline and deliver it late as if it were new — here it is dropped and the next one is sent.
 *
 * The position is never logged, reported or kept after it is sent.
 */
import { api } from '@convex/_generated/api';
import type { Id } from '@convex/_generated/dataModel';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { httpSession } from '@/lib/convex';
import { errorMessage } from '@/lib/errors';
import { onSignOut, TRIP_KEY } from '@/lib/sharedTrip';

import { readTrip, tripStep, type Point, type TripRecord } from './trip';
import { startWatch, stopWatch, STOPS_WITH_SCREEN } from './tripWatch';

type Notice = { title: string; body: string };

let current: TripRecord | null = null;
/** Storage is read only until `current` is known; a trip that ended can't come back from a late read. */
let known = false;
let reading: Promise<string | null> | null = null;
let sending = false;
let session = httpSession();

function set(trip: TripRecord | null): void {
  current = trip;
  known = true;
}

async function load(): Promise<TripRecord | null> {
  if (!known) {
    reading ??= AsyncStorage.getItem(TRIP_KEY).catch(() => null);
    const raw = await reading;
    if (!known) set(readTrip(raw, Date.now()));
  }
  return current;
}

async function keep(trip: TripRecord): Promise<void> {
  set(trip);
  // Without storage (private browsing) the trip still works until the page is left.
  await AsyncStorage.setItem(TRIP_KEY, JSON.stringify(trip)).catch(() => undefined);
}

/** Stops following this device and forgets the trip, with where it started. */
export async function forgetTrip(): Promise<void> {
  set(null);
  session = httpSession();
  await stopWatch().catch(() => undefined);
  await AsyncStorage.removeItem(TRIP_KEY).catch(() => undefined);
}
onSignOut(forgetTrip);

/** Answers that mean this trip can't go on, whatever the next position is; anything else is a lost connection. */
const OVER = new Set(['ERR_UNAUTHENTICATED', 'ERR_CONSENT_REQUIRED', 'ERR_FORBIDDEN', 'ERR_FROZEN', 'ERR_UNDERAGE']);

/** A new position of this device (`tripWatch`). One at a time; a failed one is dropped. */
export async function onPoint(point: Point): Promise<void> {
  const trip = await load();
  if (!trip) return forgetTrip();
  const now = Date.now();
  const step = tripStep(trip, point, now);
  if (step.do === 'end') return forgetTrip();
  if (step.do === 'wait' || sending) return;
  sending = true;
  try {
    const result = await session.mutation(api.trips.move, { tripId: trip.tripId as Id<'trips'>, ...step.position });
    if (current?.tripId !== trip.tripId) return; // stopped meanwhile
    if (result.sharing) await keep({ ...trip, sentAt: now });
    else await forgetTrip();
  } catch (error) {
    if (OVER.has(errorMessage(error).code) && current?.tripId === trip.tripId) await forgetTrip();
  } finally {
    sending = false;
  }
}

const follow = (notice: Notice) => startWatch((point) => void onPoint(point), notice);

/** The trip the server just started, from where this device is now. */
export async function beginTrip(trip: Omit<TripRecord, 'sentAt'>, notice: Notice): Promise<void> {
  await keep({ ...trip, sentAt: null });
  await follow(notice);
}

/** The screen opened during a trip: this device goes on if the trip is its own (another device's is left alone). */
export async function resumeTrip(tripId: string, notice: Notice): Promise<void> {
  const trip = await load();
  if (trip?.tripId === tripId) await follow(notice);
}

/** The screen closed. On the web following stops with it (`trip.keepOpen`); the trip itself goes on. */
export async function leaveScreen(): Promise<void> {
  if (STOPS_WITH_SCREEN) await stopWatch();
}
