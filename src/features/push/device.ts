/**
 * Push where neither the Android app nor a browser applies (an iOS build, which UDVASITO does not ship — iPhone users
 * use the web app): none. The Android app uses `device.android.ts`, the web app `device.web.ts` — Metro picks the file
 * by platform, TypeScript reads this one for the types.
 */
import type { ChannelNames, DeviceRegistration, PermissionState } from './types';

export const pushAvailable = false;

export async function prepareChannels(_names: ChannelNames): Promise<void> {}

export async function permissionState(): Promise<PermissionState> {
  return 'unavailable';
}

export async function askPermission(): Promise<boolean> {
  return false;
}

/** What this device registers for alerts (the web app needs the server's VAPID key), or null while not allowed. */
export async function deviceRegistration(_webPushKey: string): Promise<DeviceRegistration | null> {
  return null;
}

/** What `push.unregister` needs on sign-out, or null when this device has nothing registered. */
export async function signOutArgs(): Promise<{ endpoint?: string } | null> {
  return null;
}

/** What `push.status` needs to say whether this device is registered, or null when it has nothing to ask about. */
export async function statusArgs(): Promise<{ endpoint?: string } | null> {
  return null;
}

/** An iPhone or iPad browser outside the Home Screen app, where alerts need "Add to Home Screen" first. */
export function needsHomeScreen(): boolean {
  return false;
}

export function onTokenChange(_listener: () => void): () => void {
  return () => undefined;
}

/** The `data` of the alert the person last tapped (null when none). */
export function useTappedAlertData(): unknown {
  return null;
}
