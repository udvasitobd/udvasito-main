import type { ErrorBoundaryProps } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { ErrorState, Screen } from '@/components';
import { NotFound } from '@/components/NotFound';
import { DonorMapScreen } from '@/features/navigation/lazyScreens';
import { errorMessage } from '@/lib/errors';

/** `/alerts/[requestId]/map` — where to go (SCR-D08, F-409, F-410), an alerted donor, while `features.mapView` is on. */
export default function DonorMap() {
  return <DonorMapScreen />;
}

/** Not alerted, removed, or `features.mapView` off → "not found" (SCR-P09). */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const { t } = useTranslation();
  if (errorMessage(error).code === 'ERR_NOT_FOUND') return <NotFound />;
  return (
    <Screen title={t('request.map')}>
      <ErrorState error={error} onRetry={() => void retry()} />
    </Screen>
  );
}
