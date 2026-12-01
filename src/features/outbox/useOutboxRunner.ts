/**
 * The outbox runner (F-207), once per signed-in session in `(app)/_layout`. It tells the outbox who is signed in,
 * sends what is still waiting from before (the app was closed while offline), and reports the answers no screen is
 * waiting for any more:
 * - a request was posted → "Sent" and its page opens (SCR-M02 offline: "when sent → navigate to /request/[id]");
 * - an answer to an alert was sent → "Sent" (the alert screen updates by itself);
 * - the server refused (the request closed meanwhile, a limit, …) → the reason, so nothing fails silently.
 */
import { useConvexAuth } from 'convex/react';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { useLanguage, useToast } from '@/components';
import { useMe } from '@/features/account/Gate';
import { errorMessage, errorText } from '@/lib/errors';
import { outbox } from '@/lib/outbox';

export function useOutboxRunner(): void {
  const { t } = useTranslation();
  const language = useLanguage();
  const toast = useToast();
  const { isAuthenticated } = useConvexAuth();
  const { me } = useMe(isAuthenticated);
  const profileId = me?.profile?._id ?? null;

  useEffect(() => {
    outbox.setProfile(profileId);
    if (profileId) void outbox.flush();
  }, [profileId]);

  useEffect(
    () =>
      outbox.onSettled((settled) => {
        if (settled.claimed) return;
        const request = settled.item.kind === 'requests.create';
        if (settled.ok) {
          toast.show(t('common.sent'));
          const value = settled.value as { requestId?: string; handedOver?: boolean } | null;
          const requestId = value?.requestId;
          // A volunteer's post the family took over meanwhile (Q-080) is followed on SCR-V03.
          if (request && requestId && value?.handedOver)
            router.push({ pathname: '/volunteer/request/[id]', params: { id: requestId } });
          else if (request && requestId) router.push({ pathname: '/request/[id]', params: { id: requestId } });
          return;
        }
        const reason = errorText(errorMessage(settled.error), t, language);
        toast.show(t(request ? 'outbox.requestNotSent' : 'outbox.answerNotSent', { reason }));
      }),
    [t, language, toast],
  );
}
