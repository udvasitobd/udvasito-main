/** F-303 web push: `push.registerWebSubscription`, `push.unregister` by endpoint, the alert fan-out, `webPush.send`. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sendNotification } from 'web-push';

import { api } from './_generated/api';
import type { Id } from './_generated/dataModel';
import type { MutationCtx } from './_generated/server';
import { readAppError } from './_lib/errors';
import { pushNotifications, sendAlert, type Alert } from './_lib/push';
import { WEB_PUSH_MAX_FAILURES, WEB_PUSH_PER_PROFILE } from './push';
import { insertProfile, makeT, signIn, withPushToken, type T } from './test.setup';

vi.mock('web-push', () => ({ sendNotification: vi.fn() }));
const send = vi.mocked(sendNotification);

const P256DH = `B${'A'.repeat(86)}`;
const AUTH = 'abcdefghijklmnopqrstuv';
const endpoint = (n: number | string) => `https://fcm.googleapis.com/fcm/send/device-${n}`;
const browser = (n: number | string) => ({ endpoint: endpoint(n), p256dh: P256DH, auth: AUTH, userAgent: 'Chrome' });

async function codeOf(promise: Promise<unknown>): Promise<string | null> {
  try {
    await promise;
    return null;
  } catch (error) {
    return readAppError(error)?.code ?? `non-app error: ${String(error)}`;
  }
}

async function member(t: T, email: string) {
  const { as, userId } = await signIn(t, email);
  const profileId = await insertProfile(t, userId);
  return { as, profileId };
}

const browsersOf = (t: T, profileId: Id<'profiles'>) =>
  t.run((ctx) =>
    ctx.db
      .query('webPushSubscriptions')
      .withIndex('by_profile', (q) => q.eq('profileId', profileId))
      .collect(),
  );

const alertFor = (recipientId: Id<'profiles'>, overrides: Partial<Alert> = {}): Alert => ({
  recipientId,
  template: 'NTF-01',
  title: 'B+ blood needed near you',
  body: 'Panchlaish · 2 bags · today',
  url: '/alerts/abc123',
  androidChannel: 'blood-requests',
  isDemo: false,
  ...overrides,
});

const alert = (t: T, value: Alert) => t.run((ctx) => sendAlert(ctx as unknown as MutationCtx, value));
const notification = (t: T, id: Id<'notifications'>) => t.run((ctx) => ctx.db.get(id));

describe('push.registerWebSubscription', () => {
  it('needs a signed-in member', async () => {
    const t = makeT();
    expect(await codeOf(t.mutation(api.push.registerWebSubscription, browser(1)))).toBe('ERR_UNAUTHENTICATED');
  });

  it("accepts only a browser push service's https endpoint and well-formed keys", async () => {
    const t = makeT();
    const { as } = await member(t, 'web@example.com');
    for (const bad of [
      'http://fcm.googleapis.com/fcm/send/x',
      'https://example.com/fcm/send/x',
      'https://fcm.googleapis.com.example.com/x',
      'https://evilfcm.googleapis.com.attacker.net/x',
      'https://fcm.googleapis.com:8443/x',
      'https://user:pass@fcm.googleapis.com/x',
      'https://localhost/x',
      'not a url',
      `https://fcm.googleapis.com/${'x'.repeat(1100)}`,
    ]) {
      expect(await codeOf(as.mutation(api.push.registerWebSubscription, { ...browser(1), endpoint: bad }))).toBe(
        'ERR_VALIDATION',
      );
    }
    expect(await codeOf(as.mutation(api.push.registerWebSubscription, { ...browser(1), p256dh: 'short' }))).toBe(
      'ERR_VALIDATION',
    );
    expect(await codeOf(as.mutation(api.push.registerWebSubscription, { ...browser(1), auth: 'a b c' }))).toBe(
      'ERR_VALIDATION',
    );
    for (const good of [
      'https://fcm.googleapis.com/fcm/send/x',
      'https://updates.push.services.mozilla.com/wpush/v2/x',
      'https://wns2-par02p.notify.windows.com/w/?token=x',
      'https://web.push.apple.com/x',
    ]) {
      expect(await codeOf(as.mutation(api.push.registerWebSubscription, { ...browser(1), endpoint: good }))).toBeNull();
    }
  });

  it('one row per browser; it follows the account signed in; the oldest goes past the limit', async () => {
    const t = makeT();
    const a = await member(t, 'a@example.com');
    const b = await member(t, 'b@example.com');
    await a.as.mutation(api.push.registerWebSubscription, { ...browser(1), userAgent: `  ${'U'.repeat(400)} ` });
    await a.as.mutation(api.push.registerWebSubscription, browser(1));
    expect(await browsersOf(t, a.profileId)).toHaveLength(1);
    expect((await browsersOf(t, a.profileId))[0]).toMatchObject({ endpoint: endpoint(1), failures: 0 });
    await b.as.mutation(api.push.registerWebSubscription, browser(1));
    expect(await browsersOf(t, a.profileId)).toEqual([]);
    expect(await browsersOf(t, b.profileId)).toHaveLength(1);

    for (let n = 2; n <= WEB_PUSH_PER_PROFILE + 2; n += 1) {
      await a.as.mutation(api.push.registerWebSubscription, browser(n));
    }
    const kept = (await browsersOf(t, a.profileId)).map((s) => s.endpoint);
    expect(kept).toHaveLength(WEB_PUSH_PER_PROFILE);
    expect(kept).not.toContain(endpoint(2));
    expect(kept).toContain(endpoint(WEB_PUSH_PER_PROFILE + 2));
  });

  it('a browser that moves to an account already at the limit drops that account’s oldest', async () => {
    const t = makeT();
    const a = await member(t, 'full@example.com');
    const b = await member(t, 'other@example.com');
    await b.as.mutation(api.push.registerWebSubscription, browser('shared'));
    for (let n = 1; n <= WEB_PUSH_PER_PROFILE; n += 1) {
      await a.as.mutation(api.push.registerWebSubscription, browser(n));
    }
    await a.as.mutation(api.push.registerWebSubscription, browser('shared'));
    const kept = (await browsersOf(t, a.profileId)).map((s) => s.endpoint);
    expect(kept).toHaveLength(WEB_PUSH_PER_PROFILE);
    expect(kept).not.toContain(endpoint(1));
    expect(kept).toContain(endpoint('shared'));
    expect(await browsersOf(t, b.profileId)).toEqual([]);
  });

  it('keeps only the first 300 characters of the browser name', async () => {
    const t = makeT();
    const { as, profileId } = await member(t, 'ua@example.com');
    await as.mutation(api.push.registerWebSubscription, { ...browser(1), userAgent: `  ${'U'.repeat(400)} ` });
    expect((await browsersOf(t, profileId))[0]!.userAgent).toBe('U'.repeat(300));
  });
});

describe('push.unregister with an endpoint', () => {
  it("removes only the caller's own browser and leaves the Android app registered", async () => {
    const t = makeT();
    const a = await member(t, 'a@example.com');
    const b = await member(t, 'b@example.com');
    await withPushToken(t, a.profileId);
    await a.as.mutation(api.push.registerWebSubscription, browser(1));
    await b.as.mutation(api.push.registerWebSubscription, browser(2));
    await a.as.mutation(api.push.unregister, { endpoint: endpoint(2) });
    expect(await browsersOf(t, b.profileId)).toHaveLength(1);
    await a.as.mutation(api.push.unregister, { endpoint: endpoint(1) });
    expect(await browsersOf(t, a.profileId)).toEqual([]);
    const phone = await t.run((ctx) =>
      pushNotifications.getStatusForUser(ctx as unknown as MutationCtx, { userId: a.profileId }),
    );
    expect(phone.hasToken).toBe(true);
  });
});

describe('alerts to browsers', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubEnv('VAPID_PUBLIC_KEY', 'test-public-key');
    vi.stubEnv('VAPID_PRIVATE_KEY', 'test-private-key');
    send.mockReset();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it('an alert goes to every browser of the person, encrypted by the push service; channel webpush', async () => {
    const t = makeT();
    const { as, profileId } = await member(t, 'donor@example.com');
    await as.mutation(api.push.registerWebSubscription, browser(1));
    await as.mutation(api.push.registerWebSubscription, browser(2));
    send.mockResolvedValue({ statusCode: 201, body: '', headers: {} });
    const id = await alert(t, alertFor(profileId));
    await t.finishAllScheduledFunctions(vi.runAllTimers);

    expect(send).toHaveBeenCalledTimes(2);
    const [subscription, payload, options] = send.mock.calls[0]!;
    expect(subscription).toEqual({ endpoint: endpoint(1), keys: { p256dh: P256DH, auth: AUTH } });
    expect(JSON.parse(payload as string)).toEqual({
      title: 'B+ blood needed near you',
      body: 'Panchlaish · 2 bags · today',
      url: '/alerts/abc123',
      notificationId: id,
      urgent: true,
    });
    expect(options).toMatchObject({
      vapidDetails: { subject: 'https://udvasito.com', publicKey: 'test-public-key', privateKey: 'test-private-key' },
      urgency: 'high',
      TTL: 6 * 60 * 60,
    });
    expect(await notification(t, id)).toMatchObject({ channel: 'webpush', status: 'sent' });
    for (const s of await browsersOf(t, profileId)) expect(s).toMatchObject({ failures: 0, lastSuccessAt: Date.now() });
  });

  it('an update is normal urgency and kept a day; the Android app keeps the channel expo', async () => {
    const t = makeT();
    const { as, profileId } = await member(t, 'both@example.com');
    await withPushToken(t, profileId);
    await as.mutation(api.push.registerWebSubscription, browser(1));
    send.mockResolvedValue({ statusCode: 201, body: '', headers: {} });
    const id = await alert(t, alertFor(profileId, { template: 'NTF-05', androidChannel: 'updates' }));
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(send.mock.calls[0]![2]).toMatchObject({ urgency: 'normal', TTL: 24 * 60 * 60 });
    expect(JSON.parse(send.mock.calls[0]![1] as string)).toMatchObject({ urgent: false });
    expect(await notification(t, id)).toMatchObject({ channel: 'expo', status: 'sent' });
  });

  it('nobody with a browser: nothing is scheduled and the alert waits in the app', async () => {
    const t = makeT();
    const { profileId } = await member(t, 'app@example.com');
    const id = await alert(t, alertFor(profileId));
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(send).not.toHaveBeenCalled();
    expect(await notification(t, id)).toMatchObject({ channel: 'inapp', status: 'sent' });
  });

  it('a gone subscription is removed; other failures count and the 5th in a row removes it', async () => {
    const t = makeT();
    const { as, profileId } = await member(t, 'flaky@example.com');
    await as.mutation(api.push.registerWebSubscription, browser('gone'));
    await as.mutation(api.push.registerWebSubscription, browser('flaky'));
    send.mockImplementation(async (subscription) => {
      throw Object.assign(new Error('push service said no'), {
        statusCode: subscription.endpoint.endsWith('gone') ? 410 : 500,
      });
    });
    const id = await alert(t, alertFor(profileId));
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect((await browsersOf(t, profileId)).map((s) => [s.endpoint, s.failures])).toEqual([[endpoint('flaky'), 1]]);
    expect(await notification(t, id)).toMatchObject({ channel: 'webpush', status: 'failed', failure: 'webpush' });

    for (let n = 2; n < WEB_PUSH_MAX_FAILURES; n += 1) {
      await alert(t, alertFor(profileId));
      await t.finishAllScheduledFunctions(vi.runAllTimers);
    }
    expect((await browsersOf(t, profileId))[0]!.failures).toBe(WEB_PUSH_MAX_FAILURES - 1);
    send.mockResolvedValueOnce({ statusCode: 201, body: '', headers: {} });
    await alert(t, alertFor(profileId));
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect((await browsersOf(t, profileId))[0]!.failures).toBe(0);
    for (let n = 1; n <= WEB_PUSH_MAX_FAILURES; n += 1) {
      await alert(t, alertFor(profileId));
      await t.finishAllScheduledFunctions(vi.runAllTimers);
    }
    expect(await browsersOf(t, profileId)).toEqual([]);
  });

  it('without the VAPID keys nothing is sent, no subscription is blamed, and the alert waits in the app', async () => {
    vi.stubEnv('VAPID_PRIVATE_KEY', '');
    const t = makeT();
    const { as, profileId } = await member(t, 'unset@example.com');
    await as.mutation(api.push.registerWebSubscription, browser(1));
    const id = await alert(t, alertFor(profileId));
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(send).not.toHaveBeenCalled();
    expect((await browsersOf(t, profileId))[0]!.failures).toBe(0);
    expect(await notification(t, id)).toMatchObject({ status: 'failed', failure: 'webpush' });
  });

  it('the public key is in the app config, the private one never', async () => {
    const t = makeT();
    const config = await t.query(api.public.appConfig, {});
    expect(config.webPushKey).toBe('test-public-key');
    expect(JSON.stringify(config)).not.toContain('test-private-key');
  });
});
