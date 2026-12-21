/**
 * Sign out (SCR-M06, SCR-O03 under-18 view, P0 Home): this phone or browser first stops receiving the account's
 * alerts and a trip it shares ends (F-410), then the Better Auth session ends, drafts and anything still waiting in
 * the outbox leave the device, and the app goes to sign-in.
 */
import { api } from '@convex/_generated/api';
import type { Id } from '@convex/_generated/dataModel';
import { useMutation } from 'convex/react';
import { router } from 'expo-router';
import { useState } from 'react';

import { forgetAllDrafts } from '@/features/donor/draft';
import { signOutArgs } from '@/features/push/device';
import { authClient } from '@/lib/convex';
import { outbox } from '@/lib/outbox';
import { tripToEnd } from '@/lib/sharedTrip';

export function useSignOut() {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const unregisterPush = useMutation(api.push.unregister);
  const stopTrip = useMutation(api.trips.stop);

  const signOut = async () => {
    setBusy(true);
    setFailed(false);
    try {
      // Best effort: signing out must work offline too. An account with no profile yet has no device registered.
      const device = await signOutArgs().catch(() => null);
      if (device) await unregisterPush(device).catch(() => undefined);
      const tripId = await tripToEnd().catch(() => null);
      if (tripId) await stopTrip({ tripId: tripId as Id<'trips'> }).catch(() => undefined);
      const result = await authClient.signOut();
      if (result.error) throw new Error(result.error.message);
      await forgetAllDrafts();
      await outbox.forgetAll();
      router.replace('/sign-in');
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };

  return { signOut, busy, failed };
}
