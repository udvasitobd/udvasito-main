/** Volunteer tab · SCR-V02 `/volunteer` (specs §1.4.1: approved volunteers and admins). */
import type { ErrorBoundaryProps } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { ErrorState, Screen } from '@/components';
import { VolunteerScreen } from '@/features/volunteer/VolunteerScreen';

export default function VolunteerTab() {
  return <VolunteerScreen />;
}

/** The board or duty card failed to load (SCR-V02 "error"). */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const { t } = useTranslation();
  return (
    <Screen root title={t('volunteer.title')}>
      <ErrorState error={error} onRetry={() => void retry()} />
    </Screen>
  );
}
