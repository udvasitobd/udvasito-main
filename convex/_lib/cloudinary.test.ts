import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  AFTER_UPLOAD_WAITS_MS,
  CARD_FONT_SOURCE,
  cardTransformation,
  cardUrl,
  cloudinaryConfig,
  deliverySignature,
  drawnCard,
  ensureCard,
  layerText,
  uploadSignature,
  type CardLines,
} from './cloudinary';

const config = { cloudName: 'demo-cloud', apiKey: '123456', apiSecret: 'test-secret' };
const lines: CardLines = {
  headline: 'B+ Whole blood',
  bags: '2 bags',
  place: 'Chittagong Medical College Hospital',
  area: 'Panchlaish',
  neededBy: 'Needed by 28 Nov 2026, 4:00 PM',
  link: 'udvasito.com/r/abc123',
};
const NOW = Date.UTC(2026, 10, 27, 4, 0);

describe('Cloudinary appeal card (F-1005, Q-077)', () => {
  it('is set up only when all three env values are there', () => {
    expect(cloudinaryConfig({})).toBeNull();
    expect(cloudinaryConfig({ CLOUDINARY_CLOUD_NAME: 'a', CLOUDINARY_API_KEY: 'b' })).toBeNull();
    expect(cloudinaryConfig({ CLOUDINARY_CLOUD_NAME: 'a', CLOUDINARY_API_KEY: 'b', CLOUDINARY_API_SECRET: ' ' })).toBe(
      null,
    );
    expect(
      cloudinaryConfig({ CLOUDINARY_CLOUD_NAME: ' a ', CLOUDINARY_API_KEY: 'b', CLOUDINARY_API_SECRET: 'c' }),
    ).toEqual({ cloudName: 'a', apiKey: 'b', apiSecret: 'c' });
  });

  it('signs delivery URLs as Cloudinary does (first 8 characters of URL-safe base64 SHA-1)', async () => {
    expect(await deliverySignature('c_fill,w_300,h_250/e_grayscale/sample-authenticated.png', 'abcd')).toBe(
      's--iDy_JeBq--',
    );
  });

  it('signs the decoded text, so an escaped layer signs like the text itself', async () => {
    const escaped = `l_text:f_20:${layerText('B+, ২ ব্যাগ')}/x.png`;
    expect(await deliverySignature(escaped, 's')).toBe(await deliverySignature('l_text:f_20:B+, ২ ব্যাগ/x.png', 's'));
    expect(await deliverySignature('a%zz/x.png', 's')).toMatch(/^s--[\w-]{8}--$/);
  });

  it('escapes layer text: everything encoded, commas and slashes twice', () => {
    expect(layerText('B+ Whole blood')).toBe('B%2B%20Whole%20blood');
    expect(layerText('Hospital, Chattogram')).toBe('Hospital%252C%20Chattogram');
    expect(layerText('udvasito.com/r/abc')).toBe('udvasito.com%252Fr%252Fabc');
    expect(layerText('২ ব্যাগ')).toBe(encodeURIComponent('২ ব্যাগ'));
  });

  it('signs uploads with the sorted parameters and the secret (Cloudinary’s documented example)', async () => {
    const params = {
      timestamp: '1315060510',
      public_id: 'sample_image',
      eager: 'w_400,h_300,c_pad|w_260,h_200,c_crop',
      file: 'https://example.org/a.png',
      api_key: 'ignored',
    };
    expect(await uploadSignature(params, 'abcd')).toBe('bfd09f95f331f558cbd1320e67aa8d488770583e');
  });

  it('draws the card from the base picture and one layer per line, in order, with the Bangla font', () => {
    const transformation = cardTransformation(lines);
    const parts = transformation.split('/');
    expect(parts[0]).toBe('w_1200,h_630,c_fill');
    const texts = parts
      .filter((part) => part.startsWith('l_text:'))
      .map((part) => decodeURIComponent(decodeURIComponent(part.split(',')[0]!.split(':').slice(3).join(':'))));
    expect(texts).toEqual([
      'udvasito.com/r/abc123',
      'B+ Whole blood',
      '2 bags',
      'Chittagong Medical College Hospital',
      'Panchlaish',
      'Needed by 28 Nov 2026, 4:00 PM',
    ]);
    expect(transformation).toContain(
      'l_text:udvasito:noto-sans-bengali-bold.ttf_76:B%2B%20Whole%20blood,co_rgb:C1121F',
    );
    expect(transformation).toContain('c_limit,w_1040,h_116');
    expect(transformation).toContain('fl_layer_apply,g_north_east,x_80,y_56');
  });

  it('leaves out an empty line', () => {
    expect(cardTransformation({ ...lines, area: '' }).match(/l_text:/g)).toHaveLength(5);
  });

  it('makes a signed PNG URL of the base picture', async () => {
    const url = await cardUrl(config, lines);
    const transformation = cardTransformation(lines);
    const signature = await deliverySignature(`${transformation}/udvasito/share-card-base.png`, config.apiSecret);
    expect(url).toBe(
      `https://res.cloudinary.com/demo-cloud/image/upload/${signature}/${transformation}/v1/udvasito/share-card-base.png`,
    );
    expect(url).not.toContain(config.apiSecret);
    expect(url).not.toContain(config.apiKey);
  });
});

type Call = { url: string; method: string; form: Record<string, string> };

function fakeCloudinary(answers: { head: number[]; upload?: number; throws?: boolean }) {
  const calls: Call[] = [];
  const heads = [...answers.head];
  const fetcher = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    const form: Record<string, string> = {};
    if (init?.body instanceof FormData) init.body.forEach((value, key) => (form[key] = String(value)));
    calls.push({ url, method, form });
    if (answers.throws) throw new Error('offline');
    const status = method === 'HEAD' ? (heads.shift() ?? 404) : (answers.upload ?? 200);
    return new Response(null, { status });
  });
  return { calls, fetcher: fetcher as unknown as typeof fetch };
}

describe('ensureCard', () => {
  const SITE = 'https://staging.udvasito.com/some/path';
  const waits: number[] = [];
  const wait = async (ms: number) => {
    waits.push(ms);
  };
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  beforeEach(() => {
    waits.length = 0;
    warn.mockClear();
  });

  it('returns the card at once when Cloudinary can draw it', async () => {
    const { calls, fetcher } = fakeCloudinary({ head: [200] });
    expect(await ensureCard(config, lines, SITE, fetcher, NOW)).toBe(await cardUrl(config, lines));
    expect(calls.map((c) => c.method)).toEqual(['HEAD']);
  });

  it('uploads the base picture and the font once, overwrite off, then checks again', async () => {
    const { calls, fetcher } = fakeCloudinary({ head: [404, 200] });
    expect(await ensureCard(config, lines, SITE, fetcher, NOW)).toBe(await cardUrl(config, lines));
    expect(calls.map((c) => c.method)).toEqual(['HEAD', 'POST', 'POST', 'HEAD']);
    const [base, font] = [calls[1]!, calls[2]!];
    expect(base.url).toBe('https://api.cloudinary.com/v1_1/demo-cloud/image/upload');
    expect(base.form).toMatchObject({
      file: 'https://staging.udvasito.com/share-card-base.svg',
      public_id: 'udvasito/share-card-base',
      overwrite: 'false',
      timestamp: String(NOW / 1000),
      api_key: '123456',
    });
    expect(font.url).toBe('https://api.cloudinary.com/v1_1/demo-cloud/raw/upload');
    expect(font.form).toMatchObject({
      file: CARD_FONT_SOURCE,
      public_id: 'udvasito/noto-sans-bengali-bold.ttf',
      type: 'authenticated',
      overwrite: 'false',
    });
    const { signature, api_key: _key, ...signed } = font.form;
    expect(signature).toBe(await uploadSignature(signed, config.apiSecret));
    // The secret is only ever hashed, never sent.
    for (const call of calls) expect(JSON.stringify(call)).not.toContain(config.apiSecret);
  });

  it('gives no picture when an upload fails, the card still can’t be drawn, or Cloudinary is unreachable', async () => {
    const failedUpload = fakeCloudinary({ head: [404], upload: 401 });
    expect(await ensureCard(config, lines, SITE, failedUpload.fetcher, NOW)).toBeNull();
    expect(failedUpload.calls.map((c) => c.method)).toEqual(['HEAD', 'POST', 'POST']);

    const stillMissing = fakeCloudinary({ head: [404, 404, 404, 400] });
    expect(await ensureCard(config, lines, SITE, stillMissing.fetcher, NOW, wait)).toBeNull();
    expect(stillMissing.calls.map((c) => c.method)).toEqual(['HEAD', 'POST', 'POST', 'HEAD', 'HEAD', 'HEAD']);

    const offline = fakeCloudinary({ head: [], throws: true });
    expect(await ensureCard(config, lines, SITE, offline.fetcher, NOW)).toBeNull();
    // Only HTTP statuses are logged — never a URL, a line of the card or a key.
    expect(warn.mock.calls).toEqual([
      ['[share card] image upload failed: HTTP 401'],
      ['[share card] raw upload failed: HTTP 401'],
      ['[share card] not drawn after the upload: HTTP 400'],
      ['[share card] image upload failed: no answer'],
      ['[share card] raw upload failed: no answer'],
    ]);
  });

  it('right after the first upload, checks again after a short wait until Cloudinary draws the card', async () => {
    const { calls, fetcher } = fakeCloudinary({ head: [404, 404, 200] });
    expect(await ensureCard(config, lines, SITE, fetcher, NOW, wait)).toBe(await cardUrl(config, lines));
    expect(calls.map((c) => c.method)).toEqual(['HEAD', 'POST', 'POST', 'HEAD', 'HEAD']);
    expect(waits).toEqual([AFTER_UPLOAD_WAITS_MS[1]]);
    expect(warn).not.toHaveBeenCalled();
  });
});

describe('drawnCard (the link preview)', () => {
  it('the card when Cloudinary shows it — one HEAD, never an upload', async () => {
    const { calls, fetcher } = fakeCloudinary({ head: [200] });
    expect(await drawnCard(config, lines, fetcher, 1500)).toBe(await cardUrl(config, lines));
    expect(calls.map((c) => c.method)).toEqual(['HEAD']);
  });

  it('no picture when it is not drawn, Cloudinary is unreachable, or too slow', async () => {
    const missing = fakeCloudinary({ head: [404] });
    expect(await drawnCard(config, lines, missing.fetcher, 1500)).toBeNull();
    expect(missing.calls.map((c) => c.method)).toEqual(['HEAD']);
    const offline = fakeCloudinary({ head: [], throws: true });
    expect(await drawnCard(config, lines, offline.fetcher, 1500)).toBeNull();
    const slow = vi.fn(
      (_input: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
        }),
    ) as unknown as typeof fetch;
    expect(await drawnCard(config, lines, slow, 5)).toBeNull();
  });
});
