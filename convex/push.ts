/**
 * Device registration for push alerts — specs §6.4. The Android app: an Expo push token, stored by the push component
 * under the caller's profile id. A browser (F-303, P4): a Web Push subscription in `webPushSubscriptions`, sent to by
 * `webPush.send`. Never with a phone number. The alert guide (SCR-D07, F-304) asks whether this device is registered
 * (`status`) and sends a test alert (`sendTest`).
 */
import { v } from 'convex/values';

import { internalMutation, internalQuery } from './_generated/server';
import { testAlertText } from './_lib/alertText';
import { memberMutation, memberMutationWith, memberQuery } from './_lib/auth';
import { appError } from './_lib/errors';
import { pushNotifications, sendAlert } from './_lib/push';
import { rateLimitedError, rateLimiter } from './_lib/rateLimits';

/** What `getExpoPushTokenAsync` returns: `ExponentPushToken[…]` (older SDKs: `ExpoPushToken[…]`). */
const EXPO_TOKEN = /^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,200}\]$/;

/**
 * The browsers' own push services (Chrome, Edge, Samsung Internet, Brave, Firefox, Safari). The server sends to the
 * endpoint a browser gives, so any other host is refused: a subscription can never make UDVASITO call another site.
 */
const PUSH_SERVICE_HOSTS = ['fcm.googleapis.com', 'push.services.mozilla.com', 'notify.windows.com', 'push.apple.com'];
const ENDPOINT_MAX = 1024;
/** The browser's public key (65 bytes) and auth secret (16 bytes), base64url. */
const P256DH = /^[A-Za-z0-9_-]{80,100}={0,2}$/;
const AUTH = /^[A-Za-z0-9_-]{16,44}={0,2}$/;
const USER_AGENT_MAX = 300;
/** Browsers kept per person (phone, laptop, …); registering one more drops the oldest (Q-054). */
export const WEB_PUSH_PER_PROFILE = 5;
/** specs §7 NFR: a subscription is removed after 5 failed sends in a row. */
export const WEB_PUSH_MAX_FAILURES = 5;

function pushServiceEndpoint(endpoint: string): boolean {
  if (endpoint.length > ENDPOINT_MAX) return false;
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' || url.port !== '' || url.username !== '' || url.password !== '') return false;
  return PUSH_SERVICE_HOSTS.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`));
}

/** This browser's Web Push subscription (`PushSubscription.toJSON()`), under the caller's profile — upsert by endpoint. */
export const registerWebSubscription = memberMutation({
  args: { endpoint: v.string(), p256dh: v.string(), auth: v.string(), userAgent: v.string() },
  handler: async (ctx, { endpoint, p256dh, auth, userAgent }) => {
    if (!pushServiceEndpoint(endpoint)) throw appError('ERR_VALIDATION', undefined, 'endpoint');
    if (!P256DH.test(p256dh) || !AUTH.test(auth)) throw appError('ERR_VALIDATION', undefined, 'keys');
    const profileId = ctx.caller.profile._id;
    const fields = { profileId, p256dh, auth, userAgent: userAgent.trim().slice(0, USER_AGENT_MAX), failures: 0 };
    const existing = await ctx.db
      .query('webPushSubscriptions')
      .withIndex('by_endpoint', (q) => q.eq('endpoint', endpoint))
      .first();
    if (existing?.profileId === profileId) {
      await ctx.db.patch(existing._id, fields);
      return null;
    }
    // The same browser now signed in to another account: the alerts follow the account signed in, and it counts as a
    // new browser for that account (its place in the oldest-first order too).
    if (existing) await ctx.db.delete(existing._id);
    const mine = await ctx.db
      .query('webPushSubscriptions')
      .withIndex('by_profile', (q) => q.eq('profileId', profileId))
      .take(WEB_PUSH_PER_PROFILE + 1);
    // Oldest first (creation order); keep room for this one.
    for (const old of mine.slice(0, Math.max(0, mine.length - WEB_PUSH_PER_PROFILE + 1))) await ctx.db.delete(old._id);
    await ctx.db.insert('webPushSubscriptions', { endpoint, ...fields });
    return null;
  },
});

export const registerExpoToken = memberMutation({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    if (!EXPO_TOKEN.test(token)) throw appError('ERR_VALIDATION', undefined, 'token');
    await pushNotifications.recordToken(ctx, { userId: ctx.caller.profile._id, pushToken: token });
    return null;
  },
});

/**
 * On sign-out: this device stops receiving alerts for the account — a browser names its subscription (`endpoint`);
 * the Android app removes its token. Allowed in every account state and with an older consent — a frozen account, or
 * one that has not seen the new terms yet, must still be able to stop alerts reaching a device it is leaving (a failure
 * here never stops the sign-out).
 */
export const unregister = memberMutationWith({
  statuses: ['active', 'frozen', 'suspended', 'banned', 'deletion_pending', 'underage_blocked'],
  allowStaleConsent: true,
})({
  args: { token: v.optional(v.string()), endpoint: v.optional(v.string()) },
  handler: async (ctx, { endpoint }) => {
    if (endpoint === undefined) {
      await pushNotifications.removeToken(ctx, { userId: ctx.caller.profile._id });
      return null;
    }
    const subscription = await ctx.db
      .query('webPushSubscriptions')
      .withIndex('by_endpoint', (q) => q.eq('endpoint', endpoint))
      .first();
    if (subscription && subscription.profileId === ctx.caller.profile._id) await ctx.db.delete(subscription._id);
    return null;
  },
});

/**
 * Whether alerts can reach this device (SCR-D01 point 3, SCR-D07 "Push token registered", Q-055): a browser names its
 * subscription (`endpoint`) and is registered when it belongs to the caller; without one, the Android app's token
 * (one per account) is asked about.
 */
export const status = memberQuery({
  args: { endpoint: v.optional(v.string()) },
  handler: async (ctx, { endpoint }) => {
    const profileId = ctx.caller.profile._id;
    if (endpoint === undefined) {
      const device = await pushNotifications.getStatusForUser(ctx, { userId: profileId });
      return { registered: device.hasToken && !device.paused };
    }
    if (endpoint.length > ENDPOINT_MAX) return { registered: false };
    const subscription = await ctx.db
      .query('webPushSubscriptions')
      .withIndex('by_endpoint', (q) => q.eq('endpoint', endpoint))
      .first();
    return { registered: subscription?.profileId === profileId };
  },
});

/** NTF-18 to the caller, through every device they registered — 3 per hour (specs §6.4). */
export const sendTest = memberMutation({
  args: {},
  handler: async (ctx) => {
    const { profile, isDemo } = ctx.caller;
    const limit = await rateLimiter.limit(ctx, 'pushTestPerHour', { key: profile._id });
    if (!limit.ok) throw rateLimitedError(limit.retryAfter);
    await sendAlert(ctx, {
      recipientId: profile._id,
      template: 'NTF-18',
      ...testAlertText(profile.language),
      url: '/donor/alert-guide',
      androidChannel: 'updates',
      isDemo,
    });
    return null;
  },
});

/** The browsers an alert for this person goes to (`webPush.send`). */
export const webSubscriptions = internalQuery({
  args: { profileId: v.id('profiles') },
  handler: async (ctx, { profileId }) =>
    (
      await ctx.db
        .query('webPushSubscriptions')
        .withIndex('by_profile', (q) => q.eq('profileId', profileId))
        .take(WEB_PUSH_PER_PROFILE)
    ).map(({ _id, endpoint, p256dh, auth }) => ({ _id, endpoint, p256dh, auth })),
});

/**
 * After `webPush.send`: a delivered subscription is healthy again; one the push service no longer knows (404/410) is
 * removed; any other failure counts, and the 5th in a row removes it. When no browser took an alert that went only by
 * web push, its `notifications` row becomes `failed` (it still waits in the app).
 */
export const recordWebResults = internalMutation({
  args: {
    notificationId: v.id('notifications'),
    results: v.array(
      v.object({
        subscriptionId: v.id('webPushSubscriptions'),
        outcome: v.union(v.literal('ok'), v.literal('gone'), v.literal('failed')),
      }),
    ),
  },
  handler: async (ctx, { notificationId, results }) => {
    const now = Date.now();
    for (const { subscriptionId, outcome } of results) {
      const subscription = await ctx.db.get(subscriptionId);
      if (!subscription) continue;
      if (outcome === 'ok') await ctx.db.patch(subscriptionId, { lastSuccessAt: now, failures: 0 });
      else if (outcome === 'gone' || subscription.failures + 1 >= WEB_PUSH_MAX_FAILURES)
        await ctx.db.delete(subscriptionId);
      else await ctx.db.patch(subscriptionId, { failures: subscription.failures + 1 });
    }
    const notification = await ctx.db.get(notificationId);
    if (notification?.channel === 'webpush' && !results.some((r) => r.outcome === 'ok'))
      await ctx.db.patch(notificationId, { status: 'failed', failure: 'webpush' });
    return null;
  },
});
