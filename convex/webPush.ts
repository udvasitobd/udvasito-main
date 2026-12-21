'use node';
/**
 * Web push sender (F-303, ADR-008): the standard Web Push protocol with VAPID, from a Node action with `web-push`.
 * The payload is encrypted for the browser (RFC 8291); the browser's push service (Google's, Mozilla's, Microsoft's,
 * Apple's) only carries it. It holds the same text as the Android alert — never a name or a number (P-13) — plus the
 * in-app path and the `notifications` id, so the tap opens the alert and counts as opened.
 *
 * Without the VAPID keys in the Convex environment nothing is sent and the alert waits in the app.
 */
import { v } from 'convex/values';
import { sendNotification } from 'web-push';

import { internal } from './_generated/api';
import { internalAction } from './_generated/server';

/** VAPID contact: the site, not a person's email. */
const VAPID_SUBJECT = 'https://udvasito.com';
const SEND_TIMEOUT_MS = 10_000;
/** How long a push service keeps an alert for a browser that is offline: a blood request 6 h, an update a day. */
const TTL_URGENT_S = 6 * 60 * 60;
const TTL_UPDATE_S = 24 * 60 * 60;

type Outcome = 'ok' | 'gone' | 'failed';

export const send = internalAction({
  args: {
    notificationId: v.id('notifications'),
    recipientId: v.id('profiles'),
    title: v.string(),
    body: v.string(),
    url: v.string(),
    urgent: v.boolean(),
  },
  handler: async (ctx, { notificationId, recipientId, title, body, url, urgent }) => {
    const subscriptions = await ctx.runQuery(internal.push.webSubscriptions, { profileId: recipientId });
    if (subscriptions.length === 0) return null;
    const publicKey = process.env.VAPID_PUBLIC_KEY;
    const privateKey = process.env.VAPID_PRIVATE_KEY;
    if (!publicKey || !privateKey) {
      // Not configured: the subscriptions are not at fault, so none is counted as failing.
      await ctx.runMutation(internal.push.recordWebResults, { notificationId, results: [] });
      return null;
    }
    const payload = JSON.stringify({ title, body, url, notificationId, urgent });
    const results = await Promise.all(
      subscriptions.map(
        async (subscription): Promise<{ subscriptionId: typeof subscription._id; outcome: Outcome }> => {
          try {
            await sendNotification(
              { endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } },
              payload,
              {
                vapidDetails: { subject: VAPID_SUBJECT, publicKey, privateKey },
                TTL: urgent ? TTL_URGENT_S : TTL_UPDATE_S,
                urgency: urgent ? 'high' : 'normal',
                timeout: SEND_TIMEOUT_MS,
              },
            );
            return { subscriptionId: subscription._id, outcome: 'ok' };
          } catch (error) {
            // 404 / 410: the browser unsubscribed or the subscription expired.
            const status = (error as { statusCode?: unknown } | null)?.statusCode;
            return { subscriptionId: subscription._id, outcome: status === 404 || status === 410 ? 'gone' : 'failed' };
          }
        },
      ),
    );
    await ctx.runMutation(internal.push.recordWebResults, { notificationId, results });
    return null;
  },
});
