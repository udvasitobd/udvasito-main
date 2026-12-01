/**
 * SCR-M02 · Request blood · `/request/new` (specs §3.2, stories R01–R03, F-201–F-207) — the form is
 * src/features/request/RequestFormScreen.tsx (also SCR-V05). `?dengue=1` pre-selects Platelets + the dengue chip.
 * Never lazy: this is the emergency path.
 */
import { api } from '@convex/_generated/api';
import { useQuery } from 'convex/react';
import { useLocalSearchParams } from 'expo-router';

import { LoadingScreen } from '@/features/account/Gate';
import { RequestFormScreen } from '@/features/request/RequestFormScreen';
import { emptyRequestForm } from '@/features/request/requestForm';

export default function NewRequest() {
  const me = useQuery(api.profiles.me);
  const { dengue } = useLocalSearchParams<{ dengue?: string }>();
  if (!me?.profile) return <LoadingScreen />;
  return (
    <RequestFormScreen
      initial={emptyRequestForm({ dengue: dengue === '1', myPhone: me.profile.phone })}
      phoneVerified={me.profile.phoneVerified}
    />
  );
}
