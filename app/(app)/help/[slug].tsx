import type { ErrorBoundaryProps } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { ErrorState, Screen } from '@/components';
import { NotFound } from '@/components/NotFound';
import { HelpScreen } from '@/features/navigation/lazyScreens';
import { errorMessage } from '@/lib/errors';

/** `/help/[slug]` — "I can help" from a shared link (SCR-P02, Q-077), signed in. */
export default function Help() {
  return <HelpScreen />;
}

/** An unknown, hidden or practice-mismatched link — or `features.sharedLinks` off — is "not found" (SCR-P09). */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const { t } = useTranslation();
  if (errorMessage(error).code === 'ERR_NOT_FOUND') return <NotFound />;
  return (
    <Screen title={t('alert.canHelp')}>
      <ErrorState error={error} onRetry={() => void retry()} />
    </Screen>
  );
}
