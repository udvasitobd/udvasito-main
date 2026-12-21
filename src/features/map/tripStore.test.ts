import { beforeEach, describe, expect, it, vi } from 'vitest';

const NOW = Date.UTC(2026, 11, 11, 4, 0);
const stored = new Map<string, string>();
const move = vi.fn();
const watch = { start: vi.fn(async () => undefined), stop: vi.fn(async () => undefined) };
const notice = { title: 'Sharing your trip', body: 'Open UDVASITO to stop.' };
const away = { lat: 22.36, lng: 91.83 }; // about 1.1 km from the start

vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (key: string) => stored.get(key) ?? null,
    setItem: async (key: string, value: string) => void stored.set(key, value),
    removeItem: async (key: string) => void stored.delete(key),
  },
}));
vi.mock('@/lib/convex', () => ({ httpSession: () => ({ mutation: (_f: unknown, args: unknown) => move(args) }) }));
vi.mock('./tripWatch', () => ({ STOPS_WITH_SCREEN: true, startWatch: watch.start, stopWatch: watch.stop }));

const trip = {
  tripId: 'trip1',
  endsAt: NOW + 60 * 60_000,
  start: { lat: 22.35, lng: 91.83 },
  hospital: { lat: 22.37, lng: 91.83 },
  updateSec: 15,
  tripArriveMeters: 200,
  tripStartHideMeters: 500,
};
const KEY = 'udvasito.trip';

/** A fresh start of the app: nothing in memory, the device's storage as it is. */
async function appStart() {
  vi.resetModules();
  return { ...(await import('./tripStore')), ...(await import('@/lib/sharedTrip')) };
}

beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
  stored.clear();
  move.mockReset().mockResolvedValue({ sharing: true });
  watch.start.mockClear();
  watch.stop.mockClear();
});

describe('a shared trip on this device', () => {
  it('sends the rounded position, then waits the update time', async () => {
    const store = await appStart();
    await store.beginTrip(trip, notice);
    expect(watch.start).toHaveBeenCalledOnce();
    await store.onPoint(trip.start);
    expect(move).not.toHaveBeenCalled();
    await store.onPoint({ lat: 22.360123, lng: 91.830456 });
    await store.onPoint(away);
    expect(move.mock.calls).toEqual([[{ tripId: 'trip1', lat: 22.36, lng: 91.83 }]]);
    vi.advanceTimersByTime(15_000);
    await store.onPoint(away);
    expect(move).toHaveBeenCalledTimes(2);
  });

  it('a lost connection drops that position; the next one is sent', async () => {
    const store = await appStart();
    await store.beginTrip(trip, notice);
    move.mockRejectedValueOnce(new Error('Network request failed'));
    await store.onPoint(away);
    await store.onPoint(away);
    expect(move).toHaveBeenCalledTimes(2);
    expect(stored.has(KEY)).toBe(true);
  });

  it('ends on this device when the server says so, when access is gone and when its time is over', async () => {
    const endings = [
      () => move.mockResolvedValueOnce({ sharing: false, reason: 'arrived' }),
      () => move.mockRejectedValueOnce({ data: { code: 'ERR_FROZEN' } }),
      () => vi.setSystemTime(trip.endsAt),
    ];
    for (const ending of endings) {
      vi.setSystemTime(NOW);
      const store = await appStart();
      await store.beginTrip(trip, notice);
      watch.stop.mockClear();
      ending();
      await store.onPoint(away);
      expect(watch.stop).toHaveBeenCalled();
      expect(stored.has(KEY)).toBe(false);
    }
  });

  it('a position that arrives while the trip is being stopped is not sent', async () => {
    const store = await appStart();
    await store.beginTrip(trip, notice);
    const stopping = store.forgetTrip();
    await store.onPoint(away);
    await stopping;
    await store.onPoint(away);
    expect(move).not.toHaveBeenCalled();
  });

  it('goes on after the app was closed, only for its own trip', async () => {
    await (await appStart()).beginTrip(trip, notice);
    watch.start.mockClear();
    const other = await appStart();
    await other.resumeTrip('trip2', notice);
    expect(watch.start).not.toHaveBeenCalled();
    await other.resumeTrip('trip1', notice);
    expect(watch.start).toHaveBeenCalledOnce();
    await other.onPoint(away);
    expect(move).toHaveBeenCalledOnce();
    await other.leaveScreen();
    expect(watch.stop).toHaveBeenCalled();
    expect(stored.has(KEY)).toBe(true);
  });

  it('signing out stops it and names the trip to end on the server', async () => {
    const store = await appStart();
    expect(await store.tripToEnd()).toBeNull();
    await store.beginTrip(trip, notice);
    watch.stop.mockClear();
    expect(await store.tripToEnd()).toBe('trip1');
    expect(watch.stop).toHaveBeenCalled();
    expect(stored.has(KEY)).toBe(false);
    await store.onPoint(away);
    expect(move).not.toHaveBeenCalled();
  });
});
