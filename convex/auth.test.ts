/**
 * Staging relaxations of Better Auth (dev origins, P-10 password sign-in and sign-up) follow SITE_URL and fail closed.
 * Email + password itself is on everywhere for practice sign-in (D-R4); the server hook that limits it to practice
 * accounts is tested through HTTP in `practice.test.ts`.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createAuthOptions } from './auth';

type Ctx = Parameters<typeof createAuthOptions>[0];
const options = () => createAuthOptions({} as Ctx);

describe('createAuthOptions', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('on production trusts only the site and the app scheme, never allows sign-up, and runs the practice hook', () => {
    vi.stubEnv('SITE_URL', 'https://udvasito.com');
    vi.stubEnv('PASSWORD_SIGNIN', 'true');
    const o = options();
    expect(o.trustedOrigins).toEqual(['https://udvasito.com', 'udvasito://']);
    expect(o.emailAndPassword).toMatchObject({ enabled: true, disableSignUp: true });
    expect(o.hooks.before).toBeTypeOf('function');
    expect(o.hooks.after).toBeTypeOf('function');
  });

  it('on staging adds the dev origins, and password sign-up only when switched on', () => {
    vi.stubEnv('SITE_URL', 'https://staging.udvasito.com');
    vi.stubEnv('PASSWORD_SIGNIN', 'true');
    expect(options().trustedOrigins).toContain('http://localhost:8081');
    expect(options().emailAndPassword.disableSignUp).toBe(false);
    vi.stubEnv('PASSWORD_SIGNIN', '');
    expect(options().emailAndPassword.disableSignUp).toBe(true);
  });

  it.each([[''], ['https://udvasito.vercel.app'], ['not a url']])(
    'keeps the production hardening when SITE_URL is %j (unknown)',
    (siteUrl) => {
      vi.stubEnv('SITE_URL', siteUrl);
      vi.stubEnv('PASSWORD_SIGNIN', 'true');
      const o = options();
      expect(o.trustedOrigins).not.toContain('http://localhost:8081');
      expect(o.trustedOrigins).not.toContain('exp://**');
      expect(o.emailAndPassword.disableSignUp).toBe(true);
    },
  );
});
