/**
 * SCR-M03 · My request (`/request/[id]`) — specs §4, F-407, F-501. Live (`requests.getForOwner`, with the S-33
 * HTTPS fallback through `useLiveQuery`): status chips, the units bar, **Help is on the way** with a contact card
 * per confirmed donor (CMP-SafetyCard first) and "Donor not responding" (asks first), the search timeline with counts
 * and the next-search countdown, the helpline, the "no donors yet" panel and the details. Actions: "All bags
 * arranged" / "No longer needed" (ask first), **Need more bags** (a stepper above the current number — standby donors
 * move up, a covered request searches on) and, once closed, **Reopen request** while S-34 and needed-by allow (Q-032).
 * **Report a problem** under each donor card (SCR-C01). A frozen account sees the request read-only: no actions and
 * no numbers (G6, Q-035). **Share request** (SCR-M05, Q-077) while the request is open and `features.sharedLinks` is
 * on — also step 2 of "No matching donor". The hospital slip panel (Q-081) while `features.slips` is on. Once
 * closed, **Request again** (F-210, Q-082) while `view.canRepeat` → `/request/new?repeat=<id>`.
 */
import { api } from '@convex/_generated/api';
import type { Id } from '@convex/_generated/dataModel';
import { useMutation } from 'convex/react';
import { UNITS_MAX } from '@convex/rules/request';
import { router, useLocalSearchParams, type ErrorBoundaryProps } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Banner, Button, Dialog, ErrorState, Screen, SkeletonCard, Stepper, Text, useLanguage } from '@/components';
import { Share2 } from '@/components/icons';
import { CloseDialog, type CloseReason } from '@/features/requests/CloseDialog';
import { MyRequestView, type OwnerDonor, type ReportTarget } from '@/features/requests/MyRequestView';
import { ReportSheet } from '@/features/safety/ReportSheet';
import { useAppConfig } from '@/lib/appConfig';
import { toBanglaDigits } from '@/lib/dates';
import { errorMessage, errorText } from '@/lib/errors';
import { useLiveQuery } from '@/lib/useLiveQuery';
import { useNow } from '@/lib/useNow';
const MINUTE = 60 * 1000;

/** "Donor not responding" (`request.donorNotRespondingConfirm`): the next donor is confirmed or the search goes on. */
function NotRespondingDialog({
  donor,
  requestId,
  onClose,
}: {
  donor: OwnerDonor | null;
  requestId: Id<'requests'>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const language = useLanguage();
  const mark = useMutation(api.requests.markDonorNotResponding);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const confirm = async () => {
    if (!donor) return;
    setBusy(true);
    setFailure(null);
    try {
      await mark({ requestId, responseId: donor.responseId });
      onClose();
    } catch (error) {
      setFailure(errorText(errorMessage(error), t, language));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={donor !== null}
      onClose={onClose}
      title={t('request.donorNotResponding')}
      footer={
        <View className="gap-s2">
          <Button label={t('alert.confirm')} onPress={() => void confirm()} loading={busy} block />
          <Button label={t('common.cancel')} variant="ghost" onPress={onClose} block />
        </View>
      }
    >
      <View className="gap-s4">
        <Text>{t('request.donorNotRespondingConfirm', { name: donor?.firstName ?? '' })}</Text>
        {failure ? <Banner kind="error" text={failure} /> : null}
      </View>
    </Dialog>
  );
}

/** "Need more bags": the new total, above the current one (VAL-06 at most). Mounted only while open. */
function NeedMoreDialog({
  requestId,
  current,
  onClose,
}: {
  requestId: Id<'requests'>;
  current: number;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const language = useLanguage();
  const update = useMutation(api.requests.update);
  const [units, setUnits] = useState(Math.min(UNITS_MAX, current + 1));
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const unitsLatin = t('request.unitsCount', { count: units });

  const confirm = async () => {
    setBusy(true);
    setFailure(null);
    try {
      await update({ requestId, unitsNeeded: units });
      onClose();
    } catch (error) {
      setFailure(errorText(errorMessage(error), t, language));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={t('request.needMore')}
      footer={
        <View className="gap-s2">
          <Button label={t('alert.confirm')} onPress={() => void confirm()} loading={busy} block />
          <Button label={t('common.cancel')} variant="ghost" onPress={onClose} block />
        </View>
      }
    >
      <View className="gap-s4">
        <Stepper
          label={t('request.units')}
          value={units}
          min={current + 1}
          max={UNITS_MAX}
          onStep={(delta) => setUnits((u) => Math.min(UNITS_MAX, Math.max(current + 1, u + delta)))}
          valueText={language === 'bn' ? toBanglaDigits(unitsLatin) : unitsLatin}
          increaseLabel={t('request.unitsIncrease')}
          decreaseLabel={t('request.unitsDecrease')}
        />
        {failure ? <Banner kind="error" text={failure} /> : null}
      </View>
    </Dialog>
  );
}

/** "Reopen request" — starts the search again at once (no question first: it can be closed again). */
function ReopenButton({ requestId }: { requestId: Id<'requests'> }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const reopen = useMutation(api.requests.reopen);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const onPress = async () => {
    setBusy(true);
    setFailure(null);
    try {
      await reopen({ requestId });
    } catch (error) {
      setFailure(errorText(errorMessage(error), t, language));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View className="gap-s2">
      {failure ? <Banner kind="error" text={failure} /> : null}
      <Button label={t('request.reopen')} variant="secondary" onPress={() => void onPress()} loading={busy} block />
    </View>
  );
}

export default function MyRequest() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ id: string }>();
  const requestId = params.id as Id<'requests'>;
  const view = useLiveQuery(api.requests.getForOwner, { requestId });
  const features = useAppConfig()?.features;
  const now = useNow(MINUTE);
  const [closing, setClosing] = useState<CloseReason | null>(null);
  const [notResponding, setNotResponding] = useState<OwnerDonor | null>(null);
  const [needMore, setNeedMore] = useState(false);
  const [reporting, setReporting] = useState<ReportTarget | null>(null);

  if (view === undefined) {
    return (
      <Screen title={t('home.myRequest')}>
        <SkeletonCard />
        <SkeletonCard />
      </Screen>
    );
  }

  const closed = view.request.status === 'closed';
  const covered = view.request.status === 'covered';
  const reopenable = closed && view.reopenUntil !== null && now < view.reopenUntil;
  // Only while it still asks for help: a covered request has every bag arranged (nothing to ask the public for).
  const share =
    features?.sharedLinks && view.request.status === 'live'
      ? () => router.push({ pathname: '/request/[id]/share', params: { id: requestId } })
      : undefined;
  const map =
    features?.mapView && !closed
      ? () => router.push({ pathname: '/request/[id]/map', params: { id: requestId } })
      : undefined;
  const openFooter = (
    <View className="gap-s2">
      <Button
        label={t('request.markFulfilled')}
        variant={covered ? 'primary' : 'secondary'}
        onPress={() => setClosing('fulfilled')}
        block
      />
      {share ? <Button label={t('request.share')} icon={Share2} variant="secondary" onPress={share} block /> : null}
      <View className="flex-row flex-wrap gap-s2">
        {view.request.unitsNeeded < UNITS_MAX ? (
          <View className="min-w-[140px] flex-1">
            <Button label={t('request.needMore')} variant="ghost" onPress={() => setNeedMore(true)} block />
          </View>
        ) : null}
        <View className="min-w-[140px] flex-1">
          <Button label={t('request.notNeeded')} variant="ghost" onPress={() => setClosing('not_needed')} block />
        </View>
      </View>
    </View>
  );
  const again = view.canRepeat ? (
    <Button
      label={t('requests.again')}
      variant={reopenable ? 'ghost' : 'secondary'}
      onPress={() => router.push({ pathname: '/request/new', params: { repeat: requestId } })}
      block
    />
  ) : null;
  const closedFooter =
    reopenable || again ? (
      <View className="gap-s2">
        {reopenable ? <ReopenButton requestId={requestId} /> : null}
        {again}
      </View>
    ) : undefined;
  const footer = closed ? closedFooter : openFooter;

  if (view.readOnly) {
    return (
      <Screen title={t('home.myRequest')} practice={view.practice}>
        <MyRequestView view={view} now={now} />
      </Screen>
    );
  }

  return (
    <Screen title={t('home.myRequest')} practice={view.practice} footer={footer}>
      <MyRequestView
        view={view}
        now={now}
        onNotResponding={setNotResponding}
        onReport={setReporting}
        {...(share ? { onShare: share } : {})}
        {...(map ? { onMap: map } : {})}
      />
      {closed ? null : <CloseDialog reason={closing} requestId={requestId} onClose={() => setClosing(null)} />}
      {closed ? null : (
        <NotRespondingDialog donor={notResponding} requestId={requestId} onClose={() => setNotResponding(null)} />
      )}
      {!closed && needMore ? (
        <NeedMoreDialog requestId={requestId} current={view.request.unitsNeeded} onClose={() => setNeedMore(false)} />
      ) : null}
      {reporting ? (
        <ReportSheet open subjectId={reporting.profileId} requestId={requestId} onClose={() => setReporting(null)} />
      ) : null}
    </Screen>
  );
}

/** ERR_NOT_FOUND (not mine, removed, other area) and other failures stay inside this screen. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const { t } = useTranslation();
  return (
    <Screen title={t('home.myRequest')}>
      <ErrorState error={error} onRetry={() => void retry()} />
    </Screen>
  );
}
