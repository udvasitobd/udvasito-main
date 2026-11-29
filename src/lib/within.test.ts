import { afterEach, describe, expect, it, vi } from 'vitest';

import { within } from './within';

describe('within', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('the value when it comes in time, null when late; a rejection passes through', async () => {
    vi.useFakeTimers();
    expect(await within(Promise.resolve(7), 100)).toBe(7);
    const late = within(new Promise((resolve) => setTimeout(() => resolve('slow'), 500)), 100);
    await vi.advanceTimersByTimeAsync(100);
    expect(await late).toBeNull();
    await expect(within(Promise.reject(new Error('x')), 100)).rejects.toThrow('x');
    expect(vi.getTimerCount()).toBe(1); // only the slow promise's own timer is left
  });
});
