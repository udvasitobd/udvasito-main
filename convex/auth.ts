/**
 * Sign-in — Better Auth through the official Convex component (ADR-003), following the Convex + Better Auth Expo
 * guide (web variant with crossDomain). Google for everyone. Email + password: on staging any test account when
 * PASSWORD_SIGNIN is on (P-10); everywhere, practice accounts while the practice area is on (D-R4, `practiceHooks`).
 *
 * Convex env: BETTER_AUTH_SECRET, SITE_URL (https://udvasito.com | https://staging.udvasito.com |
 * http://localhost:8081 for a developer's dev deployment), GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET,
 * PASSWORD_SIGNIN ("true" on staging only). Staging vs production comes from SITE_URL (rules/environment.ts), the same
 * source the seeds use; anything not clearly staging keeps the production hardening.
 */
import { expo } from '@better-auth/expo';
import { createClient, type GenericCtx } from '@convex-dev/better-auth';
import { convex, crossDomain } from '@convex-dev/better-auth/plugins';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { betterAuth, type BetterAuthOptions } from 'better-auth/minimal';

import { components, internal } from './_generated/api';
import type { DataModel } from './_generated/dataModel';
import type { ActionCtx } from './_generated/server';
import authConfig from './auth.config';
import { environmentFromSiteUrl } from './rules/environment';
import { practiceIdFromEmail } from './rules/practice';

export const authComponent = createClient<DataModel>(components.betterAuth);

/** The app's deep-link scheme (specs §1.2.1). */
const APP_SCHEME_ORIGIN = 'udvasito://';

/** Treats an empty env value like a missing one. */
function nonEmpty(value: string | undefined): string | undefined {
  return value === undefined || value === '' ? undefined : value;
}

/** Staging relaxations (dev origins, password sign-in) apply only when SITE_URL is clearly staging — fails closed. */
export const isStaging = () => environmentFromSiteUrl(process.env.SITE_URL) === 'staging';

/** P-10: any email + password account, for automated tests — staging only. */
const passwordTesting = () => isStaging() && nonEmpty(process.env.PASSWORD_SIGNIN) === 'true';

/** Routes that would add or change a password, an email or a linked sign-in: unused by the app (Google only). */
const CREDENTIAL_ROUTES = new Set([
  '/change-email',
  '/change-password',
  '/request-password-reset',
  '/reset-password',
  '/link-social',
  '/unlink-account',
]);

/** Same answer as a wrong PIN, so a refusal tells nobody whether an ID exists or the area is off. */
const refused = () =>
  new APIError('UNAUTHORIZED', { code: 'INVALID_EMAIL_OR_PASSWORD', message: 'Invalid email or password' });

/**
 * The D-R4 server hook (specs `/api/auth/*`). Sign-in runs in the HTTP action, whose context reaches the database
 * through internal functions (`practice.ts`); anywhere else the practice checks fail closed.
 * - `/sign-in/email` with a practice address: only while the practice area is on, only for an existing practice
 *   account, and not while its ID is locked (`PRACTICE_LOCKED`); a failed attempt uses up one try.
 * - Any other address: only on staging with PASSWORD_SIGNIN (P-10).
 * - Sign-up (also `disableSignUp`) and the credential routes: only on staging with PASSWORD_SIGNIN.
 */
function practiceHooks(ctx: GenericCtx<DataModel>) {
  const runner = 'runMutation' in ctx ? (ctx as unknown as Pick<ActionCtx, 'runQuery' | 'runMutation'>) : null;
  const practiceIdOf = (body: unknown): string | null => {
    const email = typeof body === 'object' && body !== null ? (body as { email?: unknown }).email : undefined;
    return typeof email === 'string' ? practiceIdFromEmail(email) : null;
  };
  return {
    before: createAuthMiddleware(async (c) => {
      if (c.path === '/sign-in/email') {
        const practiceId = practiceIdOf(c.body);
        if (practiceId === null) {
          if (!passwordTesting()) throw refused();
          return;
        }
        if (!runner) throw refused();
        const check = await runner.runQuery(internal.practice.signInCheck, { practiceId });
        if (check === 'locked') {
          throw new APIError('TOO_MANY_REQUESTS', { code: 'PRACTICE_LOCKED', message: 'Practice ID locked' });
        }
        if (check !== 'ok') throw refused();
        return;
      }
      if ((c.path === '/sign-up/email' || CREDENTIAL_ROUTES.has(c.path)) && !passwordTesting()) {
        throw new APIError('FORBIDDEN', { code: 'NOT_ALLOWED', message: 'Not allowed' });
      }
    }),
    after: createAuthMiddleware(async (c) => {
      if (c.path !== '/sign-in/email' || !runner) return;
      const practiceId = practiceIdOf(c.body);
      const returned: unknown = c.context.returned;
      if (practiceId === null || !(returned instanceof APIError)) return;
      if (returned.body?.code === 'INVALID_EMAIL_OR_PASSWORD') {
        await runner.runMutation(internal.practice.wrongPin, { practiceId });
      }
    }),
  };
}

export const createAuthOptions = (ctx: GenericCtx<DataModel>) => {
  const siteUrl = nonEmpty(process.env.SITE_URL) ?? 'https://udvasito.com';
  const staging = isStaging();
  // Expo Go / dev-client origins are trusted only on staging (Better Auth Expo guide, step 6).
  const devOrigins = staging ? ['exp://', 'exp://**', 'http://localhost:8081'] : [];
  return {
    appName: 'UDVASITO',
    trustedOrigins: [siteUrl, APP_SCHEME_ORIGIN, ...devOrigins],
    database: authComponent.adapter(ctx),
    emailAndPassword: {
      // On everywhere for practice sign-in (D-R4); `practiceHooks` decides who may use it. Practice accounts are made
      // by `admin.demo.createAccount`, never by sign-up.
      enabled: true,
      disableSignUp: !passwordTesting(),
      requireEmailVerification: false,
      minPasswordLength: 10,
    },
    hooks: practiceHooks(ctx),
    socialProviders: {
      google: {
        clientId: nonEmpty(process.env.GOOGLE_CLIENT_ID) ?? '',
        clientSecret: nonEmpty(process.env.GOOGLE_CLIENT_SECRET) ?? '',
        prompt: 'select_account',
      },
    },
    advanced: {
      // The session keeps the network the person signed in from — the S-25 sign-up limit's key. Same source as
      // `_lib/network.ts`: Cloudflare's own header first; a single-value x-forwarded-for as the fallback.
      ipAddress: { ipAddressHeaders: ['cf-connecting-ip', 'x-forwarded-for'] },
    },
    plugins: [expo(), convex({ authConfig }), crossDomain({ siteUrl })],
  } satisfies BetterAuthOptions;
};

export const createAuth = (ctx: GenericCtx<DataModel>) => betterAuth(createAuthOptions(ctx));
