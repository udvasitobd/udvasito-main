import type { ErrorBoundaryProps } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { ErrorState, Screen } from '@/components';
import { NotFound } from '@/components/NotFound';
import { ShareScreen } from '@/features/navigation/lazyScreens';
import { errorMessage } from '@/lib/errors';

/** `/request/[id]/share` — share your request (SCR-M05, Q-077), the owner only, while `features.sharedLinks` is on. */
export default function ShareRequest() {
  return <ShareScreen />;
}

/** Not the owner's, hidden, or `features.sharedLinks` off → "not found" (SCR-P09). */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const { t } = useTranslation();
  if (errorMessage(error).code === 'ERR_NOT_FOUND') return <NotFound />;
  return (
    <Screen title={t('share.title')}>
      <ErrorState error={error} onRetry={() => void retry()} />
    </Screen>
  );
}
