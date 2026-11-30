/**
 * Code and text that the screen on show is still waiting for: a screen loaded on demand (lazyScreens, until it is
 * on screen) or a legal text. The web fonts wait for these (src/lib/appFonts.web.ts) — about 1 MB of fonts
 * downloading at the same time would hold a 3 KB screen back by seconds on a slow connection.
 */
let pending = 0;
let waiting: (() => void)[] = [];

/** Counts one load as pending; call the returned function when it is over (calling it again does nothing). */
export function beginLoad(): () => void {
  pending += 1;
  let open = true;
  return () => {
    if (!open) return;
    open = false;
    pending -= 1;
    if (pending > 0) return;
    const ready = waiting;
    waiting = [];
    ready.forEach((resolve) => resolve());
  };
}

/** Counts `load` as pending until it settles (either way) and returns it unchanged. */
export function trackLoad<T>(load: Promise<T>): Promise<T> {
  const done = beginLoad();
  load.then(done, done);
  return load;
}

/** True while any load is still pending. */
export function loadsPending(): boolean {
  return pending > 0;
}

/** Resolves once no load is pending (at once if none is). */
export function loadsSettled(): Promise<void> {
  if (pending === 0) return Promise.resolve();
  return new Promise((resolve) => waiting.push(resolve));
}

/** As `loadsSettled`, but after `ms` at the latest: a request that hangs must not hold back what waits for it. */
export function loadsSettledWithin(ms: number): Promise<void> {
  if (pending === 0) return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    void loadsSettled().then(() => {
      clearTimeout(timer);
      resolve();
    });
  });
}
