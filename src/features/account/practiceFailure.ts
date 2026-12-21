/** What a practice sign-in failure means for the person (SCR-O02 States; codes from the `auth.ts` hook). */
export type Failure = 'invalid' | 'locked' | 'error';

export const FAILURE_KEY: Record<Failure, string> = {
  invalid: 'validation.VAL-27.invalid',
  locked: 'signin.practiceLocked',
  error: 'signin.error',
};

export function practiceFailure(error: { status?: number; code?: string } | null | undefined): Failure | null {
  if (!error) return null;
  if (error.code === 'PRACTICE_LOCKED') return 'locked';
  if (error.code === 'INVALID_EMAIL_OR_PASSWORD' || error.status === 401) return 'invalid';
  return 'error';
}
