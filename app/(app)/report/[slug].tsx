import type { ErrorBoundaryProps } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { ErrorState, Screen } from '@/components';
import { NotFound } from '@/components/NotFound';
import { ReportLinkScreen } from '@/features/navigation/lazyScreens';
import { errorMessage } from '@/lib/errors';

/** `/report/[slug]` — "Report a problem" on a shared link (SCR-P02 → SCR-C01, Q-077), signed in. */
export default function ReportLink() {
  return <ReportLinkScreen />;
}

/** An unknown, hidden or practice-mismatched link — or `features.sharedLinks` off — is "not found" (SCR-P09). */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const { t } = useTranslation();
  if (errorMessage(error).code === 'ERR_NOT_FOUND') return <NotFound />;
  return (
    <Screen title={t('report.title')}>
      <ErrorState error={error} onRetry={() => void retry()} />
    </Screen>
  );
}
