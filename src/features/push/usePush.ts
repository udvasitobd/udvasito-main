/**
 * Push alerts on this device (specs §1.2.1, §6.4, §6.8): the Android app (Expo push) and, since P4, the web app (Web
 * Push, F-303). Where neither applies every hook is a quiet no-op.
 * - `usePushRegistration` — mounted once in the signed-in layout: names the Android channels in the app language,
 *   registers this device whenever notifications are allowed (at launch, when the app comes back to the front —
 *   the person may have allowed them in Settings — and when the token changes), and opens what a tapped
 *   alert points to (marking that alert opened, `notifications.markOpened`).
 * - `useEnablePush` — the contextual permission prompt (after donor setup, SCR-D02; "Fix" on SCR-D01).
 * - `usePushPermission` — the current permission, for the "Alerts may not reach you" banner (SCR-D01).
 */
import { api } from '@convex/_generated/api';
import type { Id } from '@convex/_generated/dataModel';
import { useMutation, useQuery } from 'convex/react';
import { router, type Href } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useAppConfig } from '@/lib/appConfig';

import { tappedHref, tappedNotificationId } from './alertPath';
import {
  askPermission,
  deviceRegistration,
  onTokenChange,
  permissionState,
  prepareChannels,
  pushAvailable,
  statusArgs,
  useTappedAlertData,
} from './device';
import type { DeviceRegistration, PermissionState } from './types';

const quietly = (work: Promise<unknown>) => void work.catch(() => undefined);

const registrationKey = (device: DeviceRegistration) => (device.kind === 'expo' ? device.token : device.endpoint);

/** Screens that show whether this device is registered (`useDeviceRegistered`) look again after each registration. */
const registeredListeners = new Set<() => void>();
const announceRegistered = () => registeredListeners.forEach((listener) => listener());

/** Sends this device's registration to the server: the Expo token, or the browser's subscription. */
function useRegisterDevice() {
  const expo = useMutation(api.push.registerExpoToken);
  const web = useMutation(api.push.registerWebSubscription);
  return useCallback(
    async (device: DeviceRegistration) => {
      if (device.kind === 'expo') await expo({ token: device.token });
      else
        await web({ endpoint: device.endpoint, p256dh: device.p256dh, auth: device.auth, userAgent: device.userAgent });
      announceRegistered();
    },
    [expo, web],
  );
}

/** The web app subscribes with the server's VAPID public key ('' until it is set, or while loading). */
function useWebPushKey(): string {
  return useAppConfig()?.webPushKey ?? '';
}

function onForeground(listener: () => void): () => void {
  const subscription = AppState.addEventListener('change', (state) => {
    if (state === 'active') listener();
  });
  return () => subscription.remove();
}

export function usePushRegistration(): void {
  const { t, i18n } = useTranslation();
  const register = useRegisterDevice();
  const webPushKey = useWebPushKey();
  const registered = useRef<string | null>(null);

  useEffect(() => {
    if (!pushAvailable) return;
    quietly(
      prepareChannels({
        bloodRequests: t('notifications.channel.bloodRequests'),
        updates: t('notifications.channel.updates'),
      }),
    );
  }, [t, i18n.language]);

  useEffect(() => {
    if (!pushAvailable) return;
    const sync = async () => {
      const device = await deviceRegistration(webPushKey);
      if (!device || registrationKey(device) === registered.current) return;
      await register(device);
      registered.current = registrationKey(device);
    };
    quietly(sync());
    const stopToken = onTokenChange(() => quietly(sync()));
    const stopForeground = onForeground(() => quietly(sync()));
    return () => {
      stopToken();
      stopForeground();
    };
  }, [register, webPushKey]);

  const tapped = useTappedAlertData();
  const opened = useRef<unknown>(null);
  const markOpened = useMutation(api.notifications.markOpened);
  useEffect(() => {
    if (!tapped || tapped === opened.current) return;
    opened.current = tapped;
    const notificationId = tappedNotificationId(tapped);
    if (notificationId) quietly(markOpened({ notificationId: notificationId as Id<'notifications'> }));
    const href = tappedHref(tapped);
    if (href) router.push(href as Href);
  }, [tapped, markOpened]);
}

/** Shows the Android or browser permission question (when it may still be shown) and registers this device. */
export function useEnablePush(): () => Promise<PermissionState> {
  const register = useRegisterDevice();
  const webPushKey = useWebPushKey();
  return useCallback(async () => {
    if (!pushAvailable) return 'unavailable';
    const granted = await askPermission().catch(() => false);
    if (!granted) return permissionState().catch(() => 'unavailable' as const);
    const device = await deviceRegistration(webPushKey).catch(() => null);
    if (device) await register(device).catch(() => undefined);
    return 'granted';
  }, [register, webPushKey]);
}

/** null while checking. Re-checked whenever the app comes back to the front. */
export function usePushPermission(): [PermissionState | null, (state: PermissionState) => void] {
  const [state, setState] = useState<PermissionState | null>(pushAvailable ? null : 'unavailable');
  useEffect(() => {
    if (!pushAvailable) return;
    const check = () => quietly(permissionState().then(setState));
    check();
    return onForeground(check);
  }, []);
  return [state, setState];
}

/**
 * Whether the server can reach this device (SCR-D01 point 3 "token missing", SCR-D07 "Push token registered"): null
 * while notifications are not allowed or the answer is loading. Asked again after every registration and when the
 * app comes back to the front.
 */
export function useDeviceRegistered(permission: PermissionState | null): boolean | null {
  const granted = permission === 'granted';
  const [args, setArgs] = useState<{ endpoint?: string } | null | undefined>(undefined);
  useEffect(() => {
    if (!granted) return;
    let live = true;
    const look = () => quietly(statusArgs().then((next) => live && setArgs(next)));
    look();
    registeredListeners.add(look);
    const stopForeground = onForeground(look);
    return () => {
      live = false;
      registeredListeners.delete(look);
      stopForeground();
    };
  }, [granted]);
  const status = useQuery(api.push.status, granted && args ? args : 'skip');
  if (!granted || args === undefined) return null;
  if (args === null) return false;
  return status?.registered ?? null;
}
