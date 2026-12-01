import { describe, expect, it, vi } from 'vitest';

import { fetchImpact, newerImpact, parseImpact } from './impact';

const GROUPS = { 'A+': 4, 'A-': 0, 'B+': 7, 'B-': 1, 'AB+': 2, 'AB-': 0, 'O+': 9, 'O-': 1 };
const GOOD = {
  donorsByGroup: GROUPS,
  donorsLive: 24,
  requestsHelped: 3,
  donationsConfirmed: 5,
  updatedAt: 1_764_000_000_000,
};

describe('parseImpact', () => {
  it('keeps a well-formed snapshot, zeros included', () => {
    expect(parseImpact(GOOD)).toEqual(GOOD);
    const empty = { ...GOOD, donorsLive: 0, requestsHelped: 0, donationsConfirmed: 0 };
    expect(parseImpact(empty)).toEqual(empty);
  });

  it('drops fields it does not know', () => {
    expect(parseImpact({ ...GOOD, extra: 'x' })).toEqual(GOOD);
  });

  it.each([
    ['null', null],
    ['a string', 'ok'],
    ['an error body', { error: 'ERR_NOT_FOUND' }],
    ['a missing total', { ...GOOD, donorsLive: undefined }],
    ['a negative count', { ...GOOD, requestsHelped: -1 }],
    ['a fraction', { ...GOOD, donationsConfirmed: 1.5 }],
    ['a count as text', { ...GOOD, donorsLive: '24' }],
    ['no groups', { ...GOOD, donorsByGroup: null }],
    ['a missing group', { ...GOOD, donorsByGroup: { ...GROUPS, 'O-': undefined } }],
    ['a bad group count', { ...GOOD, donorsByGroup: { ...GROUPS, 'AB+': Number.NaN } }],
  ])('refuses %s', (_label, body) => {
    expect(parseImpact(body)).toBeNull();
  });
});

describe('fetchImpact', () => {
  const answer = (status: number, body: unknown) =>
    vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

  it('asks the public stats endpoint, past the browser’s own copy, and returns its numbers', async () => {
    const fetcher = answer(200, GOOD);
    await expect(fetchImpact('https://site.example', fetcher)).resolves.toEqual(GOOD);
    expect(fetcher).toHaveBeenCalledWith('https://site.example/public/stats', { cache: 'no-cache' });
  });

  it('returns null before the first stats run (503)', async () => {
    await expect(fetchImpact('https://site.example', answer(503, { error: 'ERR_NOT_FOUND' }))).resolves.toBeNull();
  });

  it('returns null offline', async () => {
    const offline = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    }) as unknown as typeof fetch;
    await expect(fetchImpact('https://site.example', offline)).resolves.toBeNull();
  });

  it('returns null for a body that is not JSON', async () => {
    const html = vi.fn(async () => new Response('<html>', { status: 200 })) as unknown as typeof fetch;
    await expect(fetchImpact('https://site.example', html)).resolves.toBeNull();
  });
});

describe('newerImpact', () => {
  const later = { ...GOOD, donorsLive: 25, updatedAt: GOOD.updatedAt + 300_000 };

  it('takes the first answer', () => {
    expect(newerImpact(null, GOOD)).toBe(GOOD);
  });

  it('takes a newer answer, or the same snapshot again', () => {
    expect(newerImpact(GOOD, later)).toBe(later);
    expect(newerImpact(GOOD, { ...GOOD })).toEqual(GOOD);
  });

  it('keeps the newer numbers when a slow, older answer lands after them', () => {
    expect(newerImpact(later, GOOD)).toBe(later);
  });
});
