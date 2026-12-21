/** `push.status` and `push.sendTest` (specs §6.4, SCR-D07 alert guide, NTF-18): access, ownership, the 3/hour limit. */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { api } from './_generated/api';
import type { Id } from './_generated/dataModel';
import { readAppError } from './_lib/errors';
import { insertProfile, makeT, signIn, type T } from './test.setup';

const TOKEN = 'ExponentPushToken[abcdefghij1234567890]';
const P256DH = `B${'A'.repeat(86)}`;
const AUTH = 'abcdefghijklmnopqrstuv';
const endpoint = (n: number) => `https://fcm.googleapis.com/fcm/send/guide-${n}`;
const browser = (n: number) => ({ endpoint: endpoint(n), p256dh: P256DH, auth: AUTH, userAgent: 'Chrome' });

async function codeOf(promise: Promise<unknown>): Promise<string | null> {
  try {
    await promise;
    return null;
  } catch (error) {
    return readAppError(error)?.code ?? `non-app error: ${String(error)}`;
  }
}

async function member(t: T, email: string, overrides: Parameters<typeof insertProfile>[2] = {}) {
  const { as, userId } = await signIn(t, email);
  const profileId = await insertProfile(t, userId, overrides);
  return { as, profileId };
}

const testAlerts = (t: T, profileId: Id<'profiles'>) =>
  t.run(async (ctx) =>
    (await ctx.db.query('notifications').collect()).filter(
      (n) => n.recipientId === profileId && n.template === 'NTF-18',
    ),
  );

afterEach(() => {
  vi.useRealTimers();
});

describe('push.status', () => {
  it('needs a signed-in member', async () => {
    const t = makeT();
    expect(await codeOf(t.query(api.push.status, {}))).toBe('ERR_UNAUTHENTICATED');
    expect(await codeOf(t.query(api.push.status, { endpoint: endpoint(1) }))).toBe('ERR_UNAUTHENTICATED');
  });

  it('the Android app: registered once its token is stored, not after sign-out', async () => {
    const t = makeT();
    const { as } = await member(t, 'android@example.com');
    expect(await as.query(api.push.status, {})).toEqual({ registered: false });
    await as.mutation(api.push.registerExpoToken, { token: TOKEN });
    expect(await as.query(api.push.status, {})).toEqual({ registered: true });
    await as.mutation(api.push.unregister, {});
    expect(await as.query(api.push.status, {})).toEqual({ registered: false });
  });

  it('a browser: registered only when its subscription belongs to the caller', async () => {
    const t = makeT();
    const a = await member(t, 'a@example.com');
    const b = await member(t, 'b@example.com', { phone: '+8801812345678' });
    expect(await a.as.query(api.push.status, { endpoint: endpoint(1) })).toEqual({ registered: false });
    await a.as.mutation(api.push.registerWebSubscription, browser(1));
    expect(await a.as.query(api.push.status, { endpoint: endpoint(1) })).toEqual({ registered: true });
    // Someone else's browser, an unknown one, and an over-long value all read as "not this person's".
    expect(await b.as.query(api.push.status, { endpoint: endpoint(1) })).toEqual({ registered: false });
    expect(await a.as.query(api.push.status, { endpoint: endpoint(2) })).toEqual({ registered: false });
    expect(await a.as.query(api.push.status, { endpoint: `${endpoint(1)}${'x'.repeat(1100)}` })).toEqual({
      registered: false,
    });
    // The browser moves to whoever signs in on it.
    await b.as.mutation(api.push.registerWebSubscription, browser(1));
    expect(await a.as.query(api.push.status, { endpoint: endpoint(1) })).toEqual({ registered: false });
    expect(await b.as.query(api.push.status, { endpoint: endpoint(1) })).toEqual({ registered: true });
  });
});

describe('push.sendTest', () => {
  it('needs a signed-in member', async () => {
    const t = makeT();
    expect(await codeOf(t.mutation(api.push.sendTest, {}))).toBe('ERR_UNAUTHENTICATED');
  });

  it('sends NTF-18 to the caller in their language, opening the alert guide', async () => {
    const t = makeT();
    const { as, profileId } = await member(t, 'tester@example.com', { language: 'bn' });
    await as.mutation(api.push.registerExpoToken, { token: TOKEN });
    await as.mutation(api.push.sendTest, {});
    const [row, ...more] = await testAlerts(t, profileId);
    expect(more).toEqual([]);
    expect(row).toMatchObject({ channel: 'expo', status: 'sent', isDemo: false });
    const pushed = await t.run(async (ctx) => {
      const events = await ctx.db.query('events').collect();
      return events.filter((e) => e.name === 'notification_sent').map((e) => e.props);
    });
    expect(pushed).toContainEqual({ template: 'NTF-18', channel: 'expo' });
  });

  it('with no device registered the alert waits in the app', async () => {
    const t = makeT();
    const { as, profileId } = await member(t, 'nodevice@example.com');
    await as.mutation(api.push.sendTest, {});
    expect((await testAlerts(t, profileId)).map((n) => n.channel)).toEqual(['inapp']);
  });

  it('a practice account’s test alert is practice data', async () => {
    const t = makeT();
    const { as, profileId } = await member(t, 'practice@example.com', { isDemo: true });
    await as.mutation(api.push.sendTest, {});
    expect((await testAlerts(t, profileId)).map((n) => n.isDemo)).toEqual([true]);
  });

  it('allows 3 an hour per person, then ERR_RATE_LIMITED with the minutes to wait', async () => {
    vi.useFakeTimers();
    const t = makeT();
    const a = await member(t, 'limit@example.com');
    const b = await member(t, 'other@example.com', { phone: '+8801812345678' });
    for (let n = 0; n < 3; n += 1) await a.as.mutation(api.push.sendTest, {});
    let error: unknown = null;
    await a.as.mutation(api.push.sendTest, {}).catch((caught: unknown) => (error = caught));
    expect(readAppError(error)).toMatchObject({ code: 'ERR_RATE_LIMITED' });
    expect(Number(readAppError(error)?.params?.minutes)).toBeGreaterThanOrEqual(1);
    // Someone else is not affected, and the hour passes.
    await b.as.mutation(api.push.sendTest, {});
    vi.advanceTimersByTime(61 * 60 * 1000);
    await a.as.mutation(api.push.sendTest, {});
    expect(await testAlerts(t, a.profileId)).toHaveLength(4);
  });
});
