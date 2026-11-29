/**
 * Push alerts (ADR-008): Expo push to the Android app through `@convex-dev/expo-push-notifications` (one token per
 * profile, batched delivery), and Web Push to the person's browsers (F-303, `webPush.send`, scheduled). Every alert
 * also gets a `notifications` row and a `notification_sent` event; with neither, it still waits in the app.
 */
import { PushNotifications } from '@convex-dev/expo-push-notifications';

import { components, internal } from '../_generated/api';
import type { Id } from '../_generated/dataModel';
import type { MutationCtx } from '../_generated/server';
import { logEvent } from './events';

export const pushNotifications = new PushNotifications<Id<'profiles'>>(components.pushNotifications);

/** specs §1.2.1 / §6.8: `blood-requests` (importance MAX) for NTF-01/02/07/08/16, `updates` for the rest. */
export type AndroidChannel = 'blood-requests' | 'updates';

export type Alert = {
  recipientId: Id<'profiles'>;
  template: string;
  requestId?: Id<'requests'>;
  title: string;
  body: string;
  /** In-app path the tap opens, e.g. `/alerts/<requestId>`. */
  url: string;
  androidChannel: AndroidChannel;
  isDemo: boolean;
};

/**
 * Records the alert and hands it to Expo when the recipient has an Android device registered, and to Web Push for each
 * browser they registered; otherwise it waits in the app (channel `inapp`). The row's channel is `expo` when the app
 * got it, else `webpush`. It is `sent` once handed over, the same moment `notification_sent` is logged (Expo receipts
 * are not read yet; a web push no browser took sets `failed` — `push.recordWebResults`). Returns the `notifications`
 * id, which travels in the push data so the tap can mark it opened.
 */
export async function sendAlert(ctx: MutationCtx, alert: Alert): Promise<Id<'notifications'>> {
  const notificationId = await ctx.db.insert('notifications', {
    recipientId: alert.recipientId,
    template: alert.template,
    ...(alert.requestId ? { requestId: alert.requestId } : {}),
    channel: 'expo',
    status: 'queued',
    isDemo: alert.isDemo,
  });
  const device = await pushNotifications.getStatusForUser(ctx, { userId: alert.recipientId });
  const pushed =
    device.hasToken && !device.paused
      ? await pushNotifications.sendPushNotification(ctx, {
          userId: alert.recipientId,
          notification: {
            title: alert.title,
            body: alert.body,
            data: { url: alert.url, notificationId },
            channelId: alert.androidChannel,
            priority: alert.androidChannel === 'blood-requests' ? 'high' : 'default',
            sound: 'default',
          },
          allowUnregisteredTokens: true,
        })
      : null;
  const browsers = await ctx.db
    .query('webPushSubscriptions')
    .withIndex('by_profile', (q) => q.eq('profileId', alert.recipientId))
    .first();
  if (browsers) {
    await ctx.scheduler.runAfter(0, internal.webPush.send, {
      notificationId,
      recipientId: alert.recipientId,
      title: alert.title,
      body: alert.body,
      url: alert.url,
      urgent: alert.androidChannel === 'blood-requests',
    });
  }
  const channel = pushed !== null ? 'expo' : browsers ? 'webpush' : 'inapp';
  await ctx.db.patch(notificationId, { channel, status: 'sent' });
  await logEvent(ctx, {
    name: 'notification_sent',
    isDemo: alert.isDemo,
    ...(alert.requestId ? { requestId: alert.requestId } : {}),
    props: { template: alert.template, channel },
  });
  return notificationId;
}
