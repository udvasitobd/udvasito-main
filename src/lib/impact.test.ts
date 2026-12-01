import { describe, expect, it, vi } from 'vitest';

import { fetchImpact, parseImpact } from './impact';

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

  it('asks the public stats endpoint and returns its numbers', async () => {
    const fetcher = answer(200, GOOD);
    await expect(fetchImpact('https://site.example', fetcher)).resolves.toEqual(GOOD);
    expect(fetcher).toHaveBeenCalledWith('https://site.example/public/stats');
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
