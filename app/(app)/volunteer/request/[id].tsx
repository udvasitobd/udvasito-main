/**
 * SCR-V03 · Volunteer request view (`/volunteer/request/[id]`) — opened from the board, NTF-03, NTF-05 and NTF-07.
 * Live (`volunteers.getRequest`, with the S-33 HTTPS fallback). The volunteer who claimed it, or an admin, may close
 * it ("All bags arranged" / "No longer needed", asks first). Not a volunteer → G7 (the app's gate); a request outside
 * the volunteer's districts, or across practice and real → ERR_NOT_FOUND.
 */
import { api } from '@convex/_generated/api';
import type { Id } from '@convex/_generated/dataModel';
import { useLocalSearchParams, type ErrorBoundaryProps } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Button, ErrorState, Screen, SkeletonCard } from '@/components';
import { CloseDialog, type CloseReason } from '@/features/requests/CloseDialog';
import { ReportSheet } from '@/features/safety/ReportSheet';
import { VolunteerRequestView } from '@/features/volunteer/VolunteerRequestView';
import { useLiveQuery } from '@/lib/useLiveQuery';
import { useNow } from '@/lib/useNow';

const MINUTE = 60 * 1000;

export default function VolunteerRequest() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ id: string }>();
  const requestId = params.id as Id<'requests'>;
  const view = useLiveQuery(api.volunteers.getRequest, { requestId });
  const now = useNow(MINUTE);
  const [closing, setClosing] = useState<CloseReason | null>(null);
  const [reporting, setReporting] = useState(false);

  if (view === undefined) {
    return (
      <Screen title={t('volunteer.title')}>
        <SkeletonCard />
        <SkeletonCard />
      </Screen>
    );
  }

  const footer = view.canClose ? (
    <View className="gap-s2">
      <Button
        label={t('request.markFulfilled')}
        variant={view.request.status === 'covered' ? 'primary' : 'secondary'}
        onPress={() => setClosing('fulfilled')}
        block
      />
      <Button label={t('request.notNeeded')} variant="ghost" onPress={() => setClosing('not_needed')} block />
    </View>
  ) : undefined;

  return (
    <Screen title={t('volunteer.title')} practice={view.practice} footer={footer}>
      <VolunteerRequestView view={view} now={now} onReport={() => setReporting(true)} />
      {view.canClose ? <CloseDialog reason={closing} requestId={requestId} onClose={() => setClosing(null)} /> : null}
      {reporting && view.requester ? (
        <ReportSheet
          open
          subjectId={view.requester.profileId}
          requestId={requestId}
          onClose={() => setReporting(false)}
        />
      ) : null}
    </Screen>
  );
}

/** ERR_NOT_FOUND (another district, removed, practice vs real), ERR_FORBIDDEN and other failures stay here. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const { t } = useTranslation();
  return (
    <Screen title={t('volunteer.title')}>
      <ErrorState error={error} onRetry={() => void retry()} />
    </Screen>
  );
}
