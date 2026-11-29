/**
 * Push in the browser (F-303, ADR-008): Web Push through the service worker `public/service-worker.js`, subscribed
 * with the server's VAPID public key (`public.appConfig.webPushKey`). Chrome, Edge, Firefox and Samsung Internet;
 * on iPhone only in the web app added to the Home Screen (iOS 16.4+) — elsewhere `pushAvailable` is false and alerts
 * wait in the app. A tapped alert focuses an open UDVASITO tab and is passed to it (`useTappedAlertData`); with no
 * tab open the service worker opens the alert's page itself.
 */
import { useEffect, useState } from 'react';

import type { ChannelNames, DeviceRegistration, PermissionState } from './types';

const SERVICE_WORKER = '/service-worker.js';
/** The message `public/service-worker.js` posts to an open tab when its alert is tapped. */
const TAP_MESSAGE = 'udvasito:alert-tap';

export const pushAvailable =
  typeof window !== 'undefined' &&
  typeof navigator !== 'undefined' &&
  'serviceWorker' in navigator &&
  'PushManager' in window &&
  'Notification' in window;

export async function prepareChannels(_names: ChannelNames): Promise<void> {}

export async function permissionState(): Promise<PermissionState> {
  if (!pushAvailable) return 'unavailable';
  if (Notification.permission === 'granted') return 'granted';
  return Notification.permission === 'denied' ? 'blocked' : 'ask';
}

/** The browser's own question (only while it has not been answered). True when alerts are allowed afterwards. */
export async function askPermission(): Promise<boolean> {
  if (!pushAvailable) return false;
  if (Notification.permission !== 'default') return Notification.permission === 'granted';
  return (await Notification.requestPermission()) === 'granted';
}

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const base64 = base64url.replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4));
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

function sameKey(subscription: PushSubscription, key: Uint8Array): boolean {
  const current = subscription.options.applicationServerKey;
  if (!current) return false;
  const bytes = new Uint8Array(current);
  return bytes.length === key.length && bytes.every((byte, i) => byte === key[i]);
}

/**
 * This browser's push subscription, or null while alerts are not allowed (or the server has no key yet). A
 * subscription made with an older key is replaced.
 */
export async function deviceRegistration(webPushKey: string): Promise<DeviceRegistration | null> {
  if (!webPushKey || (await permissionState()) !== 'granted') return null;
  await navigator.serviceWorker.register(SERVICE_WORKER, { scope: '/' });
  const worker = await navigator.serviceWorker.ready;
  const key = keyBytes(webPushKey);
  let subscription = await worker.pushManager.getSubscription();
  if (subscription && !sameKey(subscription, key)) {
    await subscription.unsubscribe();
    subscription = null;
  }
  subscription ??= await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  const { endpoint, keys } = subscription.toJSON();
  if (!endpoint || !keys?.p256dh || !keys.auth) return null;
  return { kind: 'web', endpoint, p256dh: keys.p256dh, auth: keys.auth, userAgent: navigator.userAgent };
}

/** On sign-out: this browser's subscription is dropped here, and named for the server to forget (null: none). */
export async function signOutArgs(): Promise<{ endpoint?: string } | null> {
  if (!pushAvailable) return null;
  const registration = await navigator.serviceWorker.getRegistration('/');
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) return null;
  const { endpoint } = subscription;
  await subscription.unsubscribe().catch(() => false);
  return { endpoint };
}

/** This browser's subscription for `push.status`, or null when it has none (so it cannot be registered). */
export async function statusArgs(): Promise<{ endpoint?: string } | null> {
  if (!pushAvailable) return null;
  const registration = await navigator.serviceWorker.getRegistration('/');
  const subscription = await registration?.pushManager.getSubscription();
  return subscription ? { endpoint: subscription.endpoint } : null;
}

/**
 * iPhone and iPad give web push only to a web app added to the Home Screen (iOS 16.4+), so Safari and every other
 * iOS browser have no push here (`pushAvailable` false) — the alert guide says how to add it (`alertGuide.ios`).
 * iPadOS reports itself as a Mac with a touch screen.
 */
export function needsHomeScreen(): boolean {
  if (typeof navigator === 'undefined' || typeof window === 'undefined') return false;
  const ios =
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  const installed =
    (navigator as Navigator & { standalone?: boolean }).standalone === true ||
    window.matchMedia?.('(display-mode: standalone)').matches === true;
  return ios && !installed;
}

/** A renewed subscription is picked up at the next launch or return to the tab (`usePushRegistration`). */
export function onTokenChange(_listener: () => void): () => void {
  return () => undefined;
}

/** The `data` of the alert the person last tapped while a UDVASITO tab was open (a new object per tap). */
export function useTappedAlertData(): unknown {
  const [data, setData] = useState<unknown>(null);
  useEffect(() => {
    if (!pushAvailable) return;
    const listener = (event: MessageEvent) => {
      const message = event.data as { type?: unknown; data?: unknown } | null;
      if (message?.type === TAP_MESSAGE && message.data && typeof message.data === 'object') {
        setData({ ...message.data });
      }
    };
    navigator.serviceWorker.addEventListener('message', listener);
    return () => navigator.serviceWorker.removeEventListener('message', listener);
  }, []);
  return data;
}
