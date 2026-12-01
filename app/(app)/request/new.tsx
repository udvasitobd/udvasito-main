/**
 * SCR-M02 · Request blood · `/request/new` (specs §3.2, stories R01–R03 and R15, F-201–F-207 and F-210) — the form is
 * src/features/request/RequestFormScreen.tsx (also SCR-V05). `?dengue=1` pre-selects Platelets + the dengue chip.
 * `?repeat=<requestId>` ("Request again", Q-082) fills it from one of my closed requests (`requests.repeatDraft`): my
 * own number as the contact and "Needed by" to choose again; the copied group, type, bags and place are kept by "Fill
 * the form for me". An empty form when it can't (not mine, switched off). Offline the empty form shows at once and the
 * copy replaces it when it arrives, unless the person already changed something. Never lazy: the emergency path.
 */
import { api } from '@convex/_generated/api';
import { useQuery } from 'convex/react';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { LoadingScreen } from '@/features/account/Gate';
import { RequestFormScreen } from '@/features/request/RequestFormScreen';
import {
  emptyRequestForm,
  REPEAT_KEPT,
  repeatFormShown,
  repeatRequestForm,
  type RepeatShown,
} from '@/features/request/requestForm';
import { useConnected } from '@/lib/connection';

export default function NewRequest() {
  const me = useQuery(api.profiles.me);
  const { dengue, repeat } = useLocalSearchParams<{ dengue?: string; repeat?: string }>();
  const draft = useQuery(api.requests.repeatDraft, repeat ? { requestId: repeat } : 'skip');
  const connected = useConnected();
  const [shown, setShown] = useState<RepeatShown | null>(null);
  // A new address (another request to copy, or `?dengue=`) is a new form.
  const address = `${repeat ?? ''}|${dengue ?? ''}`;
  const waiting = shown?.address !== address && Boolean(repeat) && draft === undefined && connected;
  if (!me?.profile || waiting) return <LoadingScreen />;
  const next = repeatFormShown(shown, address, Boolean(draft));
  if (next !== shown) setShown(next);
  const copy = next.copy && draft ? draft : null;
  return (
    <RequestFormScreen
      key={`${address}|${next.copy ? 'copy' : 'empty'}`}
      initial={
        copy
          ? repeatRequestForm(copy, me.profile.phone)
          : emptyRequestForm({ dengue: dengue === '1', myPhone: me.profile.phone })
      }
      kept={copy ? REPEAT_KEPT : undefined}
      onEdit={() => setShown((last) => (last && !last.edited ? { ...last, edited: true } : last))}
      phoneVerified={me.profile.phoneVerified}
    />
  );
}
