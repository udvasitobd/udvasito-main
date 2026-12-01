/**
 * SCR-V05 · Post for a family · `/volunteer/post` (Q-080). Approved volunteers and admins (G7). While
 * `features.volunteerPost` is off the screen says "not found".
 */
import type { ErrorBoundaryProps } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { ErrorState, Screen } from '@/components';
import { VolunteerPostScreen } from '@/features/navigation/lazyScreens';

export default function VolunteerPost() {
  return <VolunteerPostScreen />;
}

/** A failed chunk load (offline) and other failures stay here, with "Try again". */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const { t } = useTranslation();
  return (
    <Screen title={t('volunteer.title')}>
      <ErrorState error={error} onRetry={() => void retry()} />
    </Screen>
  );
}
