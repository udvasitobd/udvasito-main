import { describe, expect, it } from 'vitest';

import { createOutbox, parseOutbox, type OutboxArgs, type OutboxSettled, type OutboxStorage } from './outboxCore';

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function memoryStorage(failing = false): OutboxStorage & { value: string | null } {
  const storage = {
    value: null as string | null,
    read: () => (failing ? Promise.reject(new Error('no storage')) : Promise.resolve(storage.value)),
    write: (value: string) => {
      if (failing) return Promise.reject(new Error('no storage'));
      storage.value = value;
      return Promise.resolve();
    },
  };
  return storage;
}

/** A server that keeps one request per clientId, like `requests.create` (specs §9 idempotency). */
function idempotentServer() {
  const records = new Map<string, string>();
  const calls: OutboxArgs[] = [];
  const create = (args: OutboxArgs) => {
    calls.push(args);
    const clientId = String(args.clientId);
    if (!records.has(clientId)) records.set(clientId, `request-${records.size + 1}`);
    return { requestId: records.get(clientId) };
  };
  return { records, calls, create };
}

function deferred() {
  let resolve!: (value: unknown) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const ARGS = { clientId: 'c-1', bloodGroup: 'B+', unitsNeeded: 2 };

describe('outbox: offline post → reconnect → exactly one request (P4 DoD)', () => {
  it('posted with no network, app closed, opened again online → sent once, removed from the outbox', async () => {
    const storage = memoryStorage();
    // No network: the Convex client holds the mutation and never answers before the app is closed.
    const offline = createOutbox(storage, () => new Promise(() => undefined));
    offline.setProfile('p1');
    void offline.send('c-1', 'requests.create', ARGS);
    await settle();
    expect(offline.count()).toBe(1);
    expect(parseOutbox(storage.value)).toEqual([expect.objectContaining({ id: 'c-1', profileId: 'p1', args: ARGS })]);

    const server = idempotentServer();
    const online = createOutbox(storage, async (_kind, args) => server.create(args));
    const settled: OutboxSettled[] = [];
    online.onSettled((event) => settled.push(event));
    online.setProfile('p1');
    await online.flush();
    await settle();

    expect(server.records.size).toBe(1);
    expect(server.calls).toEqual([ARGS]);
    expect(settled).toEqual([expect.objectContaining({ claimed: false, ok: true, value: { requestId: 'request-1' } })]);
    expect(online.count()).toBe(0);
    expect(parseOutbox(storage.value)).toEqual([]);

    await online.flush();
    await settle();
    expect(server.calls).toHaveLength(1);
  });

  it('the first send reached the server but its answer was lost → the resend returns the same request', async () => {
    const storage = memoryStorage();
    const server = idempotentServer();
    const lost = createOutbox(storage, (_kind, args) => {
      server.create(args);
      return new Promise(() => undefined);
    });
    lost.setProfile('p1');
    void lost.send('c-1', 'requests.create', ARGS);
    await settle();

    const online = createOutbox(storage, async (_kind, args) => server.create(args));
    const settled: OutboxSettled[] = [];
    online.onSettled((event) => settled.push(event));
    online.setProfile('p1');
    await online.flush();
    await settle();

    expect(server.records.size).toBe(1);
    expect(settled).toEqual([expect.objectContaining({ ok: true, value: { requestId: 'request-1' } })]);
    expect(parseOutbox(storage.value)).toEqual([]);
  });

  it('on screen: waits while offline, sends once when the connection returns; Post again meanwhile is the same send', async () => {
    const storage = memoryStorage();
    const network = deferred();
    let calls = 0;
    const outbox = createOutbox(storage, () => {
      calls += 1;
      return network.promise;
    });
    const settled: OutboxSettled[] = [];
    outbox.onSettled((event) => settled.push(event));
    outbox.setProfile('p1');

    const first = outbox.send('c-1', 'requests.create', ARGS);
    await settle();
    const again = outbox.send('c-1', 'requests.create', ARGS);
    await settle();
    expect(calls).toBe(1);
    expect(outbox.count()).toBe(1);

    network.resolve({ requestId: 'request-1' });
    await expect(first).resolves.toEqual({ requestId: 'request-1' });
    await expect(again).resolves.toEqual({ requestId: 'request-1' });
    expect(settled).toEqual([expect.objectContaining({ claimed: true, ok: true })]);
    expect(outbox.count()).toBe(0);
    expect(parseOutbox(storage.value)).toEqual([]);
  });
});

describe('outbox: answers and screens', () => {
  it('a server error is final: removed, the promise rejects, the screen that sent it is told', async () => {
    const storage = memoryStorage();
    const refused = new Error('ERR_REQUEST_CLOSED');
    const outbox = createOutbox(storage, () => Promise.reject(refused));
    const settled: OutboxSettled[] = [];
    outbox.onSettled((event) => settled.push(event));
    outbox.setProfile('p1');

    await expect(outbox.send('a-1', 'responses.accept', { requestId: 'r1', clientId: 'a-1' })).rejects.toBe(refused);
    expect(settled).toEqual([expect.objectContaining({ claimed: true, ok: false, error: refused })]);
    expect(outbox.count()).toBe(0);
    expect(parseOutbox(storage.value)).toEqual([]);
  });

  it('the same id after an answer sends again (Post after correcting a field)', async () => {
    let calls = 0;
    const outbox = createOutbox(memoryStorage(), () => {
      calls += 1;
      return calls === 1 ? Promise.reject(new Error('ERR_VALIDATION')) : Promise.resolve({ requestId: 'request-1' });
    });
    outbox.setProfile('p1');
    await expect(outbox.send('c-1', 'requests.create', ARGS)).rejects.toThrow('ERR_VALIDATION');
    await expect(outbox.send('c-1', 'requests.create', { ...ARGS, unitsNeeded: 1 })).resolves.toEqual({
      requestId: 'request-1',
    });
    expect(calls).toBe(2);
  });

  it('a screen closed before the answer → the outcome goes to the runner (unclaimed)', async () => {
    const network = deferred();
    const outbox = createOutbox(memoryStorage(), () => network.promise);
    const settled: OutboxSettled[] = [];
    outbox.onSettled((event) => settled.push(event));
    outbox.setProfile('p1');

    const sent = outbox.send('d-1', 'responses.decline', { requestId: 'r1' });
    await settle();
    outbox.release('d-1');
    network.resolve(null);
    await sent;
    expect(settled).toEqual([expect.objectContaining({ claimed: false, ok: true, value: null })]);
  });

  it('flush leaves an item that is already on its way alone', async () => {
    let calls = 0;
    const outbox = createOutbox(memoryStorage(), () => {
      calls += 1;
      return new Promise(() => undefined);
    });
    outbox.setProfile('p1');
    void outbox.send('c-1', 'requests.create', ARGS);
    await settle();
    await outbox.flush();
    await settle();
    expect(calls).toBe(1);
  });
});

describe('outbox: people and storage', () => {
  it("sends and counts only the signed-in person's items; sign-out removes every item", async () => {
    const storage = memoryStorage();
    const kept = createOutbox(storage, () => new Promise(() => undefined));
    kept.setProfile('p1');
    void kept.send('c-1', 'requests.create', ARGS);
    await settle();

    const sent: OutboxArgs[] = [];
    const other = createOutbox(storage, async (_kind, args) => {
      sent.push(args);
      return null;
    });
    other.setProfile('p2');
    await other.flush();
    await settle();
    expect(sent).toEqual([]);
    expect(other.count()).toBe(0);

    other.setProfile('p1');
    expect(other.count()).toBe(1);
    await other.forgetAll();
    expect(other.count()).toBe(0);
    expect(parseOutbox(storage.value)).toEqual([]);
  });

  it('nobody signed in yet → sent but not kept', async () => {
    const storage = memoryStorage();
    const outbox = createOutbox(storage, async () => ({ requestId: 'request-1' }));
    await expect(outbox.send('c-1', 'requests.create', ARGS)).resolves.toEqual({ requestId: 'request-1' });
    expect(parseOutbox(storage.value)).toEqual([]);
  });

  it('storage that fails (private browsing, full disk) still sends', async () => {
    const outbox = createOutbox(memoryStorage(true), async () => ({ requestId: 'request-1' }));
    outbox.setProfile('p1');
    await expect(outbox.send('c-1', 'requests.create', ARGS)).resolves.toEqual({ requestId: 'request-1' });
    expect(outbox.count()).toBe(0);
  });

  it('tells subscribers when the waiting count changes', async () => {
    const network = deferred();
    const outbox = createOutbox(memoryStorage(), () => network.promise);
    const counts: number[] = [];
    outbox.subscribe(() => counts.push(outbox.count()));
    outbox.setProfile('p1');
    const sent = outbox.send('c-1', 'requests.create', ARGS);
    await settle();
    network.resolve(null);
    await sent;
    expect(counts.at(-1)).toBe(0);
    expect(counts).toContain(1);
  });
});

describe('parseOutbox', () => {
  const good = { id: 'c-1', kind: 'requests.create', args: ARGS, profileId: 'p1', at: 1 };

  it('keeps well-formed items', () => {
    expect(parseOutbox(JSON.stringify([good]))).toEqual([good]);
  });

  it('drops anything unreadable, unknown or repeated', () => {
    expect(parseOutbox(null)).toEqual([]);
    expect(parseOutbox('not json')).toEqual([]);
    expect(parseOutbox('{"id":"c-1"}')).toEqual([]);
    expect(
      parseOutbox(
        JSON.stringify([
          good,
          good,
          { ...good, id: 'c-2', kind: 'requests.delete' },
          { ...good, id: 'c-3', args: [] },
          { ...good, id: 'c-4', profileId: '' },
          { ...good, id: 'c-5', at: 'now' },
          { ...good, id: '' },
          null,
        ]),
      ),
    ).toEqual([good]);
  });
});
