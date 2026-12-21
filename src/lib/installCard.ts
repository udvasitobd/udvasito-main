/**
 * The Home "Get the app" card (SCR-M01 item 7a, F-1006, US-X07, Q-094): which install fits this browser, and its
 * "Not now". Loaded with the card only (web, while `features.installPrompts` is on); nothing goes to the server.
 */

/** What the card offers, or null when it has nothing to offer on this device. */
export type InstallKind = 'ios' | 'apk' | 'browser';

/**
 * Nothing in the installed web app; an iPhone or iPad browser → "Add to Home Screen" (alerts need it); an Android
 * browser while the APK link is set → the Android app (its alerts are the most reliable); a browser that offers
 * installing → "Install the web app"; anything else → nothing.
 */
export function installKind(device: {
  installed: boolean;
  ios: boolean;
  android: boolean;
  apk: boolean;
  offer: boolean;
}): InstallKind | null {
  if (device.installed) return null;
  if (device.ios) return 'ios';
  if (device.android && device.apk) return 'apk';
  return device.offer ? 'browser' : null;
}

/** This browser (iPadOS reports itself as a Mac with a touch screen). */
export function webDevice(): { installed: boolean; ios: boolean; android: boolean } {
  const ua = navigator.userAgent;
  return {
    installed:
      (navigator as Navigator & { standalone?: boolean }).standalone === true ||
      window.matchMedia?.('(display-mode: standalone)').matches === true,
    ios: /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1),
    android: /Android/.test(ua),
  };
}

const DISMISSED = 'udvasito.installCard';

/** "Not now" hides the card on this browser for good. */
export function installCardDismissed(): boolean {
  try {
    return window.localStorage.getItem(DISMISSED) !== null;
  } catch {
    return false;
  }
}

export function dismissInstallCard() {
  try {
    window.localStorage.setItem(DISMISSED, '1');
  } catch {
    // Storage blocked: the card simply comes back next time.
  }
}
