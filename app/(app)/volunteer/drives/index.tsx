/**
 * SCR-V07 · Campus drives · `/volunteer/drives` (Q-078). Approved volunteers and admins (G7). While
 * `features.campaignStats` is off, or in the Practice area, the server says "not found" — shown by the boundary.
 */
import type { ErrorBoundaryProps } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { ErrorState, Screen } from '@/components';
import { DrivesScreen } from '@/features/navigation/lazyScreens';

export default function Drives() {
  return <DrivesScreen />;
}

/** ERR_NOT_FOUND (switch off, Practice area) and other failures stay here, with "Try again". */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const { t } = useTranslation();
  return (
    <Screen title={t('volunteer.title')}>
      <ErrorState error={error} onRetry={() => void retry()} />
    </Screen>
  );
}
