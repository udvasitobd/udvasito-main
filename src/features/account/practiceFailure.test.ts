import { describe, expect, it } from 'vitest';

import { FAILURE_KEY, practiceFailure } from './practiceFailure';

describe('practiceFailure', () => {
  it('maps the D-R4 hook and Better Auth errors to the SCR-O02 messages', () => {
    expect(practiceFailure(null)).toBeNull();
    expect(practiceFailure({ status: 429, code: 'PRACTICE_LOCKED' })).toBe('locked');
    expect(practiceFailure({ status: 401, code: 'INVALID_EMAIL_OR_PASSWORD' })).toBe('invalid');
    expect(practiceFailure({ status: 401 })).toBe('invalid');
    expect(practiceFailure({ status: 500 })).toBe('error');
    expect(FAILURE_KEY).toEqual({
      invalid: 'validation.VAL-27.invalid',
      locked: 'signin.practiceLocked',
      error: 'signin.error',
    });
  });
});
