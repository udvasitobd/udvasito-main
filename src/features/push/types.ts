/** Notification permission on this device: allowed; not yet asked; refused for good (Android settings only); none. */
export type PermissionState = 'granted' | 'ask' | 'blocked' | 'unavailable';

/** Android channel names in the app language (specs §6.8 "Channel names"). */
export type ChannelNames = { bloodRequests: string; updates: string };

/** What this device registers for alerts: the Android app's Expo token, or a browser's Web Push subscription. */
export type DeviceRegistration =
  { kind: 'expo'; token: string } | { kind: 'web'; endpoint: string; p256dh: string; auth: string; userAgent: string };
