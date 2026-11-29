/**
 * UDVASITO web push (F-303, ADR-008). Shows an alert sent by convex/webPush.ts and opens what it points to. It does
 * nothing else: no caching and no fetch handler — the web app itself is never served from here.
 *
 * The payload (encrypted for this browser) is { title, body, url, notificationId, urgent }: the same words as the
 * Android alert, never a name or a phone number. A tap focuses an open UDVASITO tab and passes the alert to it (the
 * app marks it opened and navigates); with no tab open it opens the alert's page.
 */
const TAP_MESSAGE = 'udvasito:alert-tap';
// Only the app's own paths (src/features/push/alertPath.ts): a payload never sends anyone to another site.
const APP_PATH = /^\/[A-Za-z0-9_-]+(\/[A-Za-z0-9_-]+)*$/;
const NOTIFICATION_ID = /^[A-Za-z0-9]{8,64}$/;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let alert = null;
  try {
    alert = event.data ? event.data.json() : null;
  } catch {
    alert = null;
  }
  if (!alert || typeof alert.title !== 'string' || typeof alert.body !== 'string') return;
  const url = typeof alert.url === 'string' && APP_PATH.test(alert.url) ? alert.url : '/';
  const notificationId =
    typeof alert.notificationId === 'string' && NOTIFICATION_ID.test(alert.notificationId)
      ? alert.notificationId
      : null;
  event.waitUntil(
    self.registration.showNotification(alert.title, {
      body: alert.body,
      icon: '/icon-192.png',
      tag: notificationId || undefined,
      // A blood request stays on screen until it is seen (where the browser allows it).
      requireInteraction: alert.urgent === true,
      data: { url, notificationId },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const url = typeof data.url === 'string' && APP_PATH.test(data.url) ? data.url : '/';
  const notificationId = typeof data.notificationId === 'string' ? data.notificationId : null;
  event.waitUntil(
    (async () => {
      const tabs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const tab = tabs.find((client) => new URL(client.url).origin === self.location.origin);
      if (tab) {
        await tab.focus();
        tab.postMessage({ type: TAP_MESSAGE, data: { url, notificationId } });
        return;
      }
      // An alert's own page counts the open from `?n=` (app/(app)/alerts/[requestId].tsx).
      const href = notificationId && url.startsWith('/alerts/') ? `${url}?n=${notificationId}` : url;
      await self.clients.openWindow(href);
    })(),
  );
});
