/**
 * SCR-V08 · Drive QR code · `/volunteer/drives/[code]` (Q-078). Approved volunteers and admins (G7). An unknown
 * code, the switch off or the Practice area → "not found", shown by the boundary.
 */
import { useLocalSearchParams, type ErrorBoundaryProps } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { ErrorState, Screen } from '@/components';
import { DriveScreen } from '@/features/navigation/lazyScreens';

export default function Drive() {
  const { code } = useLocalSearchParams<{ code: string }>();
  return <DriveScreen code={code} />;
}

/** ERR_NOT_FOUND (unknown code, switch off, Practice area) and other failures stay here, with "Try again". */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const { t } = useTranslation();
  return (
    <Screen title={t('volunteer.title')}>
      <ErrorState error={error} onRetry={() => void retry()} />
    </Screen>
  );
}
