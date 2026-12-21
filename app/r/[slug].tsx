import type { ErrorBoundaryProps } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { ErrorState, Screen } from '@/components';
import { NotFound } from '@/components/NotFound';
import { SharedRequestScreen } from '@/features/navigation/lazyScreens';
import { errorMessage } from '@/lib/errors';

/** `/r/[slug]` — SCR-P02, public (Q-076). */
export default function SharedRequest() {
  return <SharedRequestScreen />;
}

/** An unknown, hidden or other-area link — or the feature switched off — is "not found" (SCR-P09). */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const { t } = useTranslation();
  if (errorMessage(error).code === 'ERR_NOT_FOUND') return <NotFound />;
  return (
    <Screen title={t('publicRequest.title')} backHref="/">
      <ErrorState error={error} onRetry={() => void retry()} />
    </Screen>
  );
}
