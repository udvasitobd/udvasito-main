/**
 * Installing the web app (SCR-P08 "Computer"): browsers that can install it (Chrome, Edge) send
 * `beforeinstallprompt` once, soon after the page loads — so it is caught at start-up and kept until the download
 * page's button or the Home card (Q-094) uses it. Browsers without it (Safari, Firefox) never show the button. Nothing on Android.
 */
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

type InstallEvent = Event & { prompt: () => Promise<void> };

let offer: InstallEvent | null = null;
let started = false;
const listeners = new Set<() => void>();

function set(next: InstallEvent | null) {
  offer = next;
  listeners.forEach((listener) => listener());
}

/** Called once at start-up (app/_layout.tsx). */
export function captureInstallOffer() {
  if (started || Platform.OS !== 'web' || typeof window === 'undefined') return;
  started = true;
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault(); // our button asks instead of the browser's own bar
    set(event as InstallEvent);
  });
  window.addEventListener('appinstalled', () => set(null));
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** `install` is null while the browser offers nothing; each offer can be used once. */
export function useInstallOffer(): { install: (() => Promise<void>) | null } {
  const current = useSyncExternalStore(
    subscribe,
    () => offer,
    () => null,
  );
  if (!current) return { install: null };
  return {
    install: async () => {
      set(null);
      await current.prompt().catch(() => undefined);
    },
  };
}
