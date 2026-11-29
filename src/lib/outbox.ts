/**
 * The app's outbox (F-207): `outboxCore` kept in the phone's storage (the browser's on the web) and sent through the
 * Convex client. It covers posting a request and answering an alert (Q-056). What it keeps — the request a person is
 * posting, with their contact number — stays on their own device only until the server answers, and sign-out removes
 * it (`useSignOut`).
 */
import { api } from '@convex/_generated/api';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { FunctionArgs, FunctionReference, FunctionReturnType } from 'convex/server';
import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';

import { convex } from './convex';
import { createOutbox, type OutboxArgs, type OutboxKind } from './outboxCore';

const STORAGE_KEY = 'udvasito.outbox';

const MUTATIONS = {
  'requests.create': api.requests.create,
  'responses.accept': api.responses.accept,
  'responses.decline': api.responses.decline,
} satisfies Record<OutboxKind, FunctionReference<'mutation'>>;

type Mutations = typeof MUTATIONS;
export type OutboxArgsOf<K extends OutboxKind> = FunctionArgs<Mutations[K]>;
export type OutboxResultOf<K extends OutboxKind> = FunctionReturnType<Mutations[K]>;

export const outbox = createOutbox(
  { read: () => AsyncStorage.getItem(STORAGE_KEY), write: (value) => AsyncStorage.setItem(STORAGE_KEY, value) },
  (kind, args) => convex.mutation(MUTATIONS[kind] as FunctionReference<'mutation'>, args),
);

/**
 * Send through the outbox from a screen. While the screen is open it gets the answer (and shows errors in place);
 * `release` — and leaving the screen — hands the answer to the app-wide runner instead (`useOutboxRunner`).
 */
export function useOutboxSend() {
  const mine = useRef(new Set<string>());
  useEffect(() => {
    const ids = mine.current;
    return () => ids.forEach((id) => outbox.release(id));
  }, []);
  const send = useCallback(<K extends OutboxKind>(kind: K, id: string, args: OutboxArgsOf<K>) => {
    mine.current.add(id);
    return outbox.send(id, kind, args as OutboxArgs) as Promise<OutboxResultOf<K>>;
  }, []);
  const release = useCallback((id: string) => {
    mine.current.delete(id);
    outbox.release(id);
  }, []);
  return useMemo(() => ({ send, release }), [send, release]);
}

/** How many of the signed-in person's actions are waiting to be sent. */
export function useOutboxCount(): number {
  return useSyncExternalStore(outbox.subscribe, outbox.count, outbox.count);
}
