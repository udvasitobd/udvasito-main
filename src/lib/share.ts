/**
 * Sharing a request (SCR-M05; SCR-P02 "Share request" for a donor who can't give now, Q-077). The share sheet is the
 * phone's own on Android and the browser's (Web Share API) on the web; a browser without one copies the text instead.
 * `expo-clipboard` loads on the first copy, not with the app (its own web chunk — specs §7.1 first-load budget).
 */
import { Platform, Share } from 'react-native';

import { SITE_URL } from './links';

/** `shared` and `copied` count as sharing (`requests.markShared`); `dismissed` and `failed` do not. */
export type ShareOutcome = 'shared' | 'copied' | 'dismissed' | 'failed';

/** The shared request's address: this website's own on the web, else this build's site (`SITE_URL`). */
export function requestLink(slug: string): string {
  const origin = Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : SITE_URL;
  return `${origin}/r/${encodeURIComponent(slug)}`;
}

export async function copyText(text: string): Promise<boolean> {
  try {
    const Clipboard = await import('expo-clipboard');
    return await Clipboard.setStringAsync(text);
  } catch {
    // The browser refused (no permission); the text stays on screen to copy by hand.
    return false;
  }
}

export async function shareOrCopy(text: string): Promise<ShareOutcome> {
  if (Platform.OS === 'web') {
    const browser = typeof navigator === 'undefined' ? undefined : navigator;
    if (browser && typeof browser.share === 'function') {
      try {
        await browser.share({ text });
        return 'shared';
      } catch (error) {
        if ((error as { name?: unknown } | null)?.name === 'AbortError') return 'dismissed';
        // Not allowed here (e.g. no user gesture): copy instead.
      }
    }
    return (await copyText(text)) ? 'copied' : 'failed';
  }
  try {
    const result = await Share.share({ message: text });
    return result.action === Share.dismissedAction ? 'dismissed' : 'shared';
  } catch {
    return 'failed';
  }
}
