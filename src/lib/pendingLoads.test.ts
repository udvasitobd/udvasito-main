import { afterEach, describe, expect, it, vi } from 'vitest';

import { beginLoad, loadsPending, loadsSettled, loadsSettledWithin, trackLoad } from './pendingLoads';

function deferred<T>() {
  let resolve: (value: T) => void = () => {};
  let reject: (error: unknown) => void = () => {};
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('pendingLoads', () => {
  it('nothing pending: settled at once', async () => {
    expect(loadsPending()).toBe(false);
    await expect(loadsSettled()).resolves.toBeUndefined();
  });

  it('settles only when every tracked load has finished, failures included', async () => {
    const screen = deferred<string>();
    const text = deferred<string>();
    const tracked = trackLoad(screen.promise);
    void trackLoad(text.promise).catch(() => undefined);
    expect(loadsPending()).toBe(true);

    let settled = false;
    void loadsSettled().then(() => {
      settled = true;
    });

    screen.resolve('About');
    await expect(tracked).resolves.toBe('About');
    await tick();
    expect(settled).toBe(false);
    expect(loadsPending()).toBe(true);

    text.reject(new Error('offline'));
    await tick();
    expect(settled).toBe(true);
    expect(loadsPending()).toBe(false);
  });

  it('returns the same promise, so its failure still reaches the caller', async () => {
    const load = deferred<string>();
    const tracked = trackLoad(load.promise);
    expect(tracked).toBe(load.promise);
    load.reject(new Error('offline'));
    await expect(tracked).rejects.toThrow('offline');
    await tick();
    expect(loadsPending()).toBe(false);
  });

  it('a load begun by hand is pending until it is ended, once', async () => {
    const end = beginLoad();
    const other = beginLoad();
    expect(loadsPending()).toBe(true);
    end();
    end();
    expect(loadsPending()).toBe(true);
    other();
    expect(loadsPending()).toBe(false);
    await expect(loadsSettled()).resolves.toBeUndefined();
  });

  it('a load that starts after the others settled is waited for anew', async () => {
    const first = deferred<void>();
    void trackLoad(first.promise);
    first.resolve();
    await tick();
    expect(loadsPending()).toBe(false);

    const second = deferred<void>();
    void trackLoad(second.promise);
    let settled = false;
    void loadsSettled().then(() => {
      settled = true;
    });
    await tick();
    expect(settled).toBe(false);
    second.resolve();
    await tick();
    expect(settled).toBe(true);
  });

  describe('loadsSettledWithin', () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    it('nothing pending: settled at once', async () => {
      await expect(loadsSettledWithin(3000)).resolves.toBeUndefined();
    });

    it('resolves as soon as the loads settle, before the limit', async () => {
      vi.useFakeTimers();
      const load = deferred<void>();
      void trackLoad(load.promise);
      let settled = false;
      void loadsSettledWithin(3000).then(() => {
        settled = true;
      });
      await vi.advanceTimersByTimeAsync(1000);
      expect(settled).toBe(false);
      load.resolve();
      await vi.advanceTimersByTimeAsync(0);
      expect(settled).toBe(true);
      expect(vi.getTimerCount()).toBe(0);
    });

    it('a load that hangs is waited for until the limit only', async () => {
      vi.useFakeTimers();
      const end = beginLoad();
      let settled = false;
      void loadsSettledWithin(3000).then(() => {
        settled = true;
      });
      await vi.advanceTimersByTimeAsync(2999);
      expect(settled).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      expect(settled).toBe(true);
      expect(loadsPending()).toBe(true);
      end();
      expect(loadsPending()).toBe(false);
    });
  });
});
