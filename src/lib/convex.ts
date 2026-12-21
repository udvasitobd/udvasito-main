/**
 * The app's Convex client and Better Auth client (Convex + Better Auth Expo guide; ADR-003).
 * Web: cross-domain plugin (session cookie kept by the client, `?ott=` token handled by ConvexBetterAuthProvider).
 * Android: Expo plugin (session in SecureStore; Google opens in the system browser and returns to udvasito://).
 */
import { expoClient } from '@better-auth/expo/client';
import { convexClient, crossDomainClient } from '@convex-dev/better-auth/client/plugins';
import { createAuthClient } from 'better-auth/react';
import { ConvexHttpClient } from 'convex/browser';
import { ConvexReactClient } from 'convex/react';
import type { FunctionArgs, FunctionReference, FunctionReturnType } from 'convex/server';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

// Expo inlines EXPO_PUBLIC_* at build time only when read like this (no dynamic access).
const convexUrl = process.env.EXPO_PUBLIC_CONVEX_URL;
const convexSiteUrl = process.env.EXPO_PUBLIC_CONVEX_SITE_URL;

if (!convexUrl || !convexSiteUrl) {
  throw new Error('EXPO_PUBLIC_CONVEX_URL and EXPO_PUBLIC_CONVEX_SITE_URL must be set (run `npm run convex` once).');
}

export const CONVEX_SITE_URL = convexSiteUrl;

export const convex = new ConvexReactClient(convexUrl, {
  // Sign-in state comes from Better Auth; don't hold the page while a stale token refreshes.
  unsavedChangesWarning: false,
});

export const authClient = createAuthClient({
  baseURL: convexSiteUrl,
  plugins: [
    convexClient(),
    ...(Platform.OS === 'web'
      ? [crossDomainClient()]
      : [expoClient({ scheme: 'udvasito', storagePrefix: 'udvasito', storage: SecureStore })]),
  ],
});

/**
 * Web: whether this browser keeps a sign-in that has not expired (the cross-domain plugin's store). Only a hint for
 * what to show while the session is being checked; the server decides whether it is still valid.
 */
export function hasStoredSession(): boolean {
  if (Platform.OS !== 'web') return false;
  try {
    return authClient.getCookie().includes('.session_token=');
  } catch {
    return false;
  }
}

/** This session's Convex token, or null (signed out, or the request for it did not get through). */
async function sessionToken(): Promise<string | null> {
  const { data } = await authClient.convex.token({ fetchOptions: { throw: false } });
  return data?.token ?? null;
}

/**
 * One query over HTTPS, signed in as the current session — the real-time fallback (`useLiveQuery`) when the
 * WebSocket is down but plain requests still get through.
 */
export async function queryOverHttp<Query extends FunctionReference<'query'>>(
  query: Query,
  args: FunctionArgs<Query>,
): Promise<FunctionReturnType<Query>> {
  const client = new ConvexHttpClient(convexUrl as string);
  const token = await sessionToken();
  if (token) client.setAuth(token);
  return client.query(query, args);
}

/** A token lives for 15 minutes; one is reused for this long. */
const REUSE_TOKEN_MS = 5 * 60 * 1000;

/**
 * Many small changes over HTTPS that each either arrive now or fail now (a shared trip's positions): the live
 * connection would keep them while offline and deliver them late. One token is reused for a few minutes.
 */
export function httpSession() {
  let client: ConvexHttpClient | null = null;
  let until = 0;
  return {
    async mutation<Mutation extends FunctionReference<'mutation'>>(
      mutation: Mutation,
      args: FunctionArgs<Mutation>,
    ): Promise<FunctionReturnType<Mutation>> {
      if (!client || Date.now() >= until) {
        const token = await sessionToken();
        if (!token) throw new Error('No session token');
        client = new ConvexHttpClient(convexUrl as string);
        client.setAuth(token);
        until = Date.now() + REUSE_TOKEN_MS;
      }
      try {
        return await client.mutation(mutation, args);
      } catch (error) {
        client = null;
        throw error;
      }
    },
  };
}
