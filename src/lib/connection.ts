/**
 * The real-time connection, as two small facts for the screens: whether it is up (the outbox state line "Waiting for
 * network", F-207) and when it went down (CMP-OfflineBanner "Last updated hh:mm", specs §1.4 network states). Screens
 * keep the last answers Convex sent them, so those answers are as fresh as the moment the connection dropped.
 */
import { useSyncExternalStore } from 'react';

import { convex } from './convex';

const isConnected = () => convex.connectionState().isWebSocketConnected;
const subscribeConnection = (listener: () => void) => convex.subscribeToConnectionState(() => listener());

/** True while the real-time connection is up; changes only when it connects or drops. */
export function useConnected(): boolean {
  return useSyncExternalStore(subscribeConnection, isConnected, isConnected);
}

let everConnected = false;
let droppedAt: number | null = null;
const dropListeners = new Set<() => void>();

const track = (connected: boolean) => {
  const before = droppedAt;
  if (connected) {
    everConnected = true;
    droppedAt = null;
  } else if (everConnected && droppedAt === null) {
    droppedAt = Date.now();
  }
  if (droppedAt !== before) dropListeners.forEach((listener) => listener());
};
track(isConnected());
convex.subscribeToConnectionState((state) => track(state.isWebSocketConnected));

const subscribeDrop = (listener: () => void) => {
  dropListeners.add(listener);
  return () => void dropListeners.delete(listener);
};
const getDroppedAt = () => droppedAt;

/** When the connection dropped (the data on screen is from then), or null while connected or never connected. */
export function useLastUpdated(): number | null {
  return useSyncExternalStore(subscribeDrop, getDroppedAt, getDroppedAt);
}
