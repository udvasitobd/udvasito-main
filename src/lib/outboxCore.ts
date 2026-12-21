/**
 * The on-device outbox (F-207, US-X03: "unsent actions wait in an on-device outbox and are sent automatically when the
 * connection returns"). This is the core, with no React Native or Convex imports, so plain Node tests can run it;
 * `outbox.ts` connects it to the phone's storage and the Convex client.
 *
 * - `send` writes the item to storage first, then hands it to the transport (the Convex client, which holds a mutation
 *   while the connection is down and sends it when the connection returns). If the app is closed before the answer
 *   arrives, the item is still in storage and `flush` sends it on the next start with the same id (the `clientId`), so
 *   the server returns the first result instead of making a second record (specs §9 idempotency).
 * - An item leaves the outbox when the server answers, success or error. An error is final: the Convex client only
 *   retries network trouble, and does that by itself.
 * - The screen that sends an item claims it and shows the outcome itself. An item whose screen is gone (closed, or the
 *   app was restarted) settles unclaimed, and the app-wide runner tells the person.
 * - Items carry the profile that made them: `flush` sends only the signed-in person's, `forgetAll` (sign-out) removes
 *   every item from the device.
 */

export const OUTBOX_KINDS = ['requests.create', 'responses.accept', 'responses.decline'] as const;
export type OutboxKind = (typeof OUTBOX_KINDS)[number];
export type OutboxArgs = Record<string, unknown>;
export type OutboxItem = { id: string; kind: OutboxKind; args: OutboxArgs; profileId: string; at: number };

export type OutboxStorage = { read: () => Promise<string | null>; write: (value: string) => Promise<void> };
export type OutboxTransport = (kind: OutboxKind, args: OutboxArgs) => Promise<unknown>;
export type OutboxSettled = { item: OutboxItem; claimed: boolean } & (
  { ok: true; value: unknown } | { ok: false; error: unknown }
);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isKind = (value: unknown): value is OutboxKind => OUTBOX_KINDS.some((kind) => kind === value);

/** The stored outbox; anything unreadable is dropped (an old or damaged entry must never stop the app). */
export function parseOutbox(raw: string | null): OutboxItem[] {
  if (!raw) return [];
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];
  const items: OutboxItem[] = [];
  const seen = new Set<string>();
  for (const entry of data) {
    if (!isRecord(entry)) continue;
    const { id, kind, args, profileId, at } = entry;
    if (typeof id !== 'string' || id === '' || seen.has(id) || !isKind(kind) || !isRecord(args)) continue;
    if (typeof profileId !== 'string' || profileId === '' || typeof at !== 'number' || !Number.isFinite(at)) continue;
    seen.add(id);
    items.push({ id, kind, args, profileId, at });
  }
  return items;
}

export type Outbox = ReturnType<typeof createOutbox>;

export function createOutbox(storage: OutboxStorage, transport: OutboxTransport, now: () => number = Date.now) {
  let items: OutboxItem[] = [];
  let loading: Promise<void> | null = null;
  let profileId: string | null = null;
  let pending = 0;
  const inFlight = new Map<string, Promise<unknown>>();
  const claims = new Set<string>();
  const settledListeners = new Set<(settled: OutboxSettled) => void>();
  const changeListeners = new Set<() => void>();

  const changed = () => {
    pending = profileId ? items.filter((item) => item.profileId === profileId).length : 0;
    changeListeners.forEach((listener) => listener());
  };

  // Writes go one after another, each with the list as it was when it was made. Storage trouble (private browsing, a
  // full disk) only means the item is not kept across a restart; it is still sent.
  let writing: Promise<void> = Promise.resolve();
  const save = () => {
    const snapshot = JSON.stringify(items);
    writing = writing.then(() => storage.write(snapshot)).catch(() => undefined);
    changed();
    return writing;
  };

  const load = () => {
    loading ??= storage
      .read()
      .catch(() => null)
      .then((raw) => {
        items = parseOutbox(raw);
        changed();
      });
    return loading;
  };

  const run = (item: OutboxItem): Promise<unknown> => {
    const running = inFlight.get(item.id);
    if (running) return running;
    const settle = async (outcome: { ok: true; value: unknown } | { ok: false; error: unknown }) => {
      items = items.filter((stored) => stored.id !== item.id);
      await save();
      inFlight.delete(item.id);
      const claimed = claims.delete(item.id);
      settledListeners.forEach((listener) => listener({ item, claimed, ...outcome }));
    };
    const promise = Promise.resolve()
      .then(() => transport(item.kind, item.args))
      .then(
        async (value) => {
          await settle({ ok: true, value });
          return value;
        },
        async (error: unknown) => {
          await settle({ ok: false, error });
          throw error;
        },
      );
    inFlight.set(item.id, promise);
    return promise;
  };

  return {
    /** The signed-in person (null when signed out); new items are kept for them and `flush` sends only theirs. */
    setProfile(id: string | null) {
      profileId = id;
      changed();
    },

    /**
     * Keep the item, send it and claim it for the calling screen. The same id while it is still on its way returns
     * the same promise (one send); the same id after an answer (e.g. Post again after a correction) sends again.
     */
    async send(id: string, kind: OutboxKind, args: OutboxArgs): Promise<unknown> {
      claims.add(id);
      await load();
      const running = inFlight.get(id);
      if (running) return running;
      const item: OutboxItem = { id, kind, args, profileId: profileId ?? '', at: now() };
      if (profileId) {
        items = [...items.filter((stored) => stored.id !== id), item];
        await save();
      }
      return run(item);
    },

    /** The screen that claimed the item is gone: the runner reports its outcome instead. */
    release(id: string) {
      claims.delete(id);
    },

    /** Send every kept item of the signed-in person that is not already on its way (app start, sign-in). */
    async flush(): Promise<void> {
      await load();
      if (!profileId) return;
      for (const item of items) {
        if (item.profileId === profileId && !inFlight.has(item.id)) run(item).catch(() => undefined);
      }
    },

    /** Sign-out: nothing a person saved offline stays on a shared phone. */
    async forgetAll(): Promise<void> {
      await load();
      items = [];
      claims.clear();
      await save();
    },

    /** How many of the signed-in person's items are waiting (CMP-OfflineBanner). */
    count: () => pending,

    subscribe(listener: () => void) {
      changeListeners.add(listener);
      return () => void changeListeners.delete(listener);
    },

    onSettled(listener: (settled: OutboxSettled) => void) {
      settledListeners.add(listener);
      return () => void settledListeners.delete(listener);
    },
  };
}
