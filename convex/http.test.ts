/**
 * HTTP endpoints (specs §6.5): `/health`, and `/public/helpline` — the number for people who cannot sign in, limited
 * to 30 an hour per network (CF-Connecting-IP, hashed; never stored).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { makeT } from './test.setup';

/** A request from one network (documentation addresses, RFC 5737). */
const from = (address: string) => ({ method: 'GET', headers: { 'cf-connecting-ip': address } });

afterEach(() => {
  vi.useRealTimers();
});

describe('GET /health', () => {
  it('answers ok and is never cached', async () => {
    const t = makeT();
    const response = await t.fetch('/health', { method: 'GET' });
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toMatchObject({ ok: true });
  });
});

describe('GET /public/helpline', () => {
  it('gives null until the super-admin sets the number, then the number; never cached, for the web app only', async () => {
    const t = makeT();
    const before = await t.fetch('/public/helpline', from('203.0.113.1'));
    expect(before.status).toBe(200);
    expect(await before.json()).toEqual({ phone: null });
    expect(before.headers.get('Cache-Control')).toBe('no-store');
    expect(before.headers.get('Access-Control-Allow-Origin')).toMatch(/^https?:\/\/[^/]+$/);

    await t.run((ctx) => ctx.db.insert('settings', { key: 'fallbackContactPhone', value: '+8801812345678' }));
    const after = await t.fetch('/public/helpline', from('203.0.113.1'));
    expect(await after.json()).toEqual({ phone: '+8801812345678' });
  });

  it('allows 30 an hour per network, then 429 with the minutes to wait; other networks are not affected', async () => {
    vi.useFakeTimers();
    const t = makeT();
    for (let n = 0; n < 30; n += 1) {
      expect((await t.fetch('/public/helpline', from('203.0.113.7'))).status).toBe(200);
    }
    const limited = await t.fetch('/public/helpline', from('203.0.113.7'));
    expect(limited.status).toBe(429);
    const body = (await limited.json()) as { retryAfterMin: number; phone?: unknown };
    expect(body.retryAfterMin).toBeGreaterThanOrEqual(1);
    expect(body).not.toHaveProperty('phone');
    expect(limited.headers.get('Cache-Control')).toBe('no-store');

    // A caller cannot pick a fresh bucket by writing x-forwarded-for: Cloudflare's header decides.
    const spoofed = await t.fetch('/public/helpline', {
      method: 'GET',
      headers: { 'cf-connecting-ip': '203.0.113.7', 'x-forwarded-for': '198.51.100.9' },
    });
    expect(spoofed.status).toBe(429);

    expect((await t.fetch('/public/helpline', from('203.0.113.8'))).status).toBe(200);
    vi.advanceTimersByTime(61 * 60 * 1000);
    expect((await t.fetch('/public/helpline', from('203.0.113.7'))).status).toBe(200);
  });
});
