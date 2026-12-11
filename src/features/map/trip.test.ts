import { describe, expect, it } from 'vitest';

import { readTrip, tripStep, type TripRecord } from './trip';

const NOW = Date.UTC(2026, 11, 11, 4, 0);
/** One degree of latitude is about 111 km: 0.001 is about 111 m. */
const START = { lat: 22.35, lng: 91.83 };
const HOSPITAL = { lat: 22.37, lng: 91.83 };
const trip: TripRecord = {
  tripId: 'trip1',
  endsAt: NOW + 60_000,
  start: START,
  hospital: HOSPITAL,
  updateSec: 15,
  tripArriveMeters: 200,
  tripStartHideMeters: 500,
  sentAt: null,
};

describe('tripStep', () => {
  it('sends nothing near where the trip started', () => {
    expect(tripStep(trip, START, NOW)).toEqual({ do: 'wait' });
    expect(tripStep(trip, { lat: 22.354, lng: 91.83 }, NOW)).toEqual({ do: 'wait' }); // about 440 m away
  });

  it('then sends the position, rounded', () => {
    expect(tripStep(trip, { lat: 22.356123, lng: 91.830456 }, NOW)).toEqual({
      do: 'send',
      position: { lat: 22.356, lng: 91.83 },
    });
  });

  it('sends at once when the hospital is near the start', () => {
    const near = { ...trip, hospital: { lat: 22.351, lng: 91.83 } };
    expect(tripStep(near, START, NOW).do).toBe('send');
  });

  it('waits the update time between two positions, and ends with the trip', () => {
    const away = { lat: 22.36, lng: 91.83 };
    expect(tripStep({ ...trip, sentAt: NOW - 14_000 }, away, NOW)).toEqual({ do: 'wait' });
    expect(tripStep({ ...trip, sentAt: NOW - 15_000 }, away, NOW).do).toBe('send');
    expect(tripStep(trip, away, trip.endsAt)).toEqual({ do: 'end' });
  });

  it('never sends a place outside Bangladesh', () => {
    expect(tripStep(trip, { lat: 0, lng: 0 }, NOW)).toEqual({ do: 'wait' });
    expect(tripStep(trip, { lat: Number.NaN, lng: 91.83 }, NOW)).toEqual({ do: 'wait' });
  });
});

describe('readTrip', () => {
  it('reads a running trip back', () => {
    expect(readTrip(JSON.stringify(trip), NOW)).toEqual(trip);
    expect(readTrip(JSON.stringify({ ...trip, hospital: null, sentAt: NOW }), NOW)?.hospital).toBeNull();
  });

  it('is null for nothing, a damaged record or a trip that is over', () => {
    expect(readTrip(null, NOW)).toBeNull();
    expect(readTrip('{', NOW)).toBeNull();
    expect(readTrip('null', NOW)).toBeNull();
    expect(readTrip(JSON.stringify({ ...trip, start: { lat: 1 } }), NOW)).toBeNull();
    expect(readTrip(JSON.stringify(trip), trip.endsAt)).toBeNull();
  });
});
