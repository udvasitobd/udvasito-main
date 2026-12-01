/**
 * SCR-M02 · Request blood · `/request/new` (specs §3.2, stories R01–R03 and R15, F-201–F-207 and F-210) — the form is
 * src/features/request/RequestFormScreen.tsx (also SCR-V05). `?dengue=1` pre-selects Platelets + the dengue chip.
 * `?repeat=<requestId>` ("Request again", Q-082) fills it from one of my closed requests (`requests.repeatDraft`): my
 * own number as the contact and "Needed by" to choose again; an empty form when it can't (not mine, switched off) or
 * while offline. Never lazy: this is the emergency path.
 */
import { api } from '@convex/_generated/api';
import { useQuery } from 'convex/react';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { LoadingScreen } from '@/features/account/Gate';
import { RequestFormScreen } from '@/features/request/RequestFormScreen';
import { emptyRequestForm, repeatRequestForm } from '@/features/request/requestForm';
import { useConnected } from '@/lib/connection';

export default function NewRequest() {
  const me = useQuery(api.profiles.me);
  const { dengue, repeat } = useLocalSearchParams<{ dengue?: string; repeat?: string }>();
  const draft = useQuery(api.requests.repeatDraft, repeat ? { requestId: repeat } : 'skip');
  const connected = useConnected();
  // Once the form is up it stays up: a copy arriving later never replaces what the person typed meanwhile.
  const [shown, setShown] = useState(false);
  if (!me?.profile || (!shown && repeat && draft === undefined && connected)) return <LoadingScreen />;
  if (!shown) setShown(true);
  return (
    <RequestFormScreen
      initial={
        draft
          ? repeatRequestForm(draft, me.profile.phone)
          : emptyRequestForm({ dengue: dengue === '1', myPhone: me.profile.phone })
      }
      phoneVerified={me.profile.phoneVerified}
    />
  );
}
