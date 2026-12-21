/**
 * SCR-M09 · Did the donation happen? · `/confirm/[requestId]` (specs §3.2, F-502, G-19, Q-033). Opened from NTF-10
 * and from Home. The body is `OutcomeView`; answers go to `responses.recordOutcome`.
 */
import { api } from '@convex/_generated/api';
import type { Id } from '@convex/_generated/dataModel';
import { useMutation } from 'convex/react';
import { useLocalSearchParams, type ErrorBoundaryProps } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { ErrorState, Screen, SkeletonCard } from '@/components';
import { OutcomeView } from '@/features/navigation/lazyScreens';
import { useLiveQuery } from '@/lib/useLiveQuery';

export default function DonationOutcome() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ requestId: string }>();
  const requestId = params.requestId as Id<'requests'>;
  const view = useLiveQuery(api.responses.outcomeView, { requestId });
  const record = useMutation(api.responses.recordOutcome);

  if (view === undefined) {
    return (
      <Screen title={t('confirm.title')}>
        <SkeletonCard />
      </Screen>
    );
  }

  return (
    <Screen title={t('confirm.title')} practice={view.practice}>
      <OutcomeView
        view={view}
        onAnswer={async (responseId, outcome) => {
          await record({ requestId, responseId, outcome });
        }}
      />
    </Screen>
  );
}

/** ERR_NOT_FOUND (not asked, removed, other area) and other failures stay inside this screen. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const { t } = useTranslation();
  return (
    <Screen title={t('confirm.title')}>
      <ErrorState error={error} onRetry={() => void retry()} />
    </Screen>
  );
}
