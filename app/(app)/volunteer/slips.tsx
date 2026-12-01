/**
 * SCR-V04 · Slip checks · `/volunteer/slips` (Q-081). Approved volunteers and admins (G7). While `features.slips` is
 * off the screen says "not found".
 */
import type { ErrorBoundaryProps } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { ErrorState, Screen } from '@/components';
import { SlipChecksScreen } from '@/features/navigation/lazyScreens';

export default function SlipChecks() {
  return <SlipChecksScreen />;
}

/** A failed chunk load (offline) and other failures stay here, with "Try again". */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const { t } = useTranslation();
  return (
    <Screen title={t('slips.title')}>
      <ErrorState error={error} onRetry={() => void retry()} />
    </Screen>
  );
}
