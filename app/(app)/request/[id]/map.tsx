import type { ErrorBoundaryProps } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { ErrorState, Screen } from '@/components';
import { NotFound } from '@/components/NotFound';
import { RequestMapScreen } from '@/features/navigation/lazyScreens';
import { errorMessage } from '@/lib/errors';

/** `/request/[id]/map` — donors near you (SCR-M11, F-409), the owner only, while `features.mapView` is on. */
export default function RequestMap() {
  return <RequestMapScreen />;
}

/** Not the owner's, hidden, or `features.mapView` off → "not found" (SCR-P09). */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const { t } = useTranslation();
  if (errorMessage(error).code === 'ERR_NOT_FOUND') return <NotFound />;
  return (
    <Screen title={t('request.map')}>
      <ErrorState error={error} onRetry={() => void retry()} />
    </Screen>
  );
}
