/**
 * SCR-D04 · Request for you (`/alerts/[requestId]`) — specs §4, F-401–F-405, D16. Live: the screen follows my answer
 * and the request (`responses.getForDonor`, with the S-33 HTTPS fallback through `useLiveQuery`).
 * - Not answered yet: the request, the note, `common.notMedicalAdvice`, **I can help** / **Can't this time**.
 * - Confirmed: `alert.confirmed`, CMP-SafetyCard, the requester's CMP-ContactCard, Directions, patient and ward; the
 *   "Still coming?" card after NTF-08 (Yes, on my way / I can't make it anymore) and **I can't make it anymore**
 *   (P2, PRD §5.5): withdrawing asks first (`alert.cantMakeItConfirm`), then the place goes to another donor.
 * - Standby: `alert.standby`, no contact details. Declined / withdrew: what I answered. Closed: `alerts.closedItem`.
 * Opening the screen marks the alert opened once (`responses.markOpened`; `?n=` is the tapped push notification).
 * **Report a problem** (SCR-C01, story D08: "on every request and after contact is shared") is at the bottom.
 *
 * Not yet: the offline outbox.
 */
import { api } from '@convex/_generated/api';
import type { Id } from '@convex/_generated/dataModel';
import { useMutation } from 'convex/react';
import { router, useLocalSearchParams, type ErrorBoundaryProps } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import {
  Banner,
  Button,
  ContactCard,
  Dialog,
  ErrorState,
  SafetyCard,
  Screen,
  SkeletonCard,
  Text,
  useLanguage,
} from '@/components';
import { Flag } from '@/components/icons';
import { AcceptSheet, DeclineSheet } from '@/features/alerts/AnswerSheets';
import { RequestDetails, type DonorView } from '@/features/alerts/RequestDetails';
import { ReportSheet } from '@/features/safety/ReportSheet';
import { useAppConfig } from '@/lib/appConfig';
import { errorMessage, errorText } from '@/lib/errors';
import { useLiveQuery } from '@/lib/useLiveQuery';
import { useNow } from '@/lib/useNow';

const MINUTE = 60 * 1000;
const NOTIFICATION_ID = /^[A-Za-z0-9]{8,64}$/;

function Confirmed({ view }: { view: DonorView }) {
  const { t } = useTranslation();
  const requester = view.requester;
  return (
    <View className="gap-s4">
      {view.request.closed ? null : <Banner kind="success" text={t('alert.confirmed')} />}
      {view.myResponse.callMode === 'donor_calls' ? <Banner kind="info" text={t('alert.confirmedCallMode')} /> : null}
      {requester?.phone ? <SafetyCard /> : null}
      {requester ? (
        <ContactCard
          name={requester.firstName ?? t('volunteerPost.family')}
          role={t('contact.role.requester')}
          phone={requester.phone}
          {...(view.contactsPaused ? { note: t('request.revealsFrozen') } : {})}
        />
      ) : null}
    </View>
  );
}

/** "Still coming?" (NTF-08) — "Yes, on my way" answers at once; "I can't make it anymore" asks first. */
function StillComing({ view, onCant }: { view: DonorView; onCant: () => void }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const answer = useMutation(api.responses.answerStillComing);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const hospital = view.request.place[language] || view.request.place.en;

  const onMyWay = async () => {
    setBusy(true);
    setFailure(null);
    try {
      await answer({ responseId: view.myResponse.responseId, answer: 'yes' });
    } catch (error) {
      setFailure(errorText(errorMessage(error), t, language));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View className="gap-s3 rounded-md border-2 border-brand-primary bg-app p-s4">
      <Text variant="heading" accessibilityRole="header">
        {t('alert.stillComing', { hospital })}
      </Text>
      <Button label={t('alert.onMyWay')} onPress={() => void onMyWay()} loading={busy} block />
      <Button label={t('alert.cantMakeIt')} variant="secondary" onPress={onCant} block />
      {failure ? <Banner kind="error" text={failure} /> : null}
    </View>
  );
}

type Leaving = 'withdraw' | 'stillComing' | null;

/** Confirms "I can't make it anymore" (`alert.cantMakeItConfirm`) — from the button or from the "Still coming?" card. */
function LeaveDialog({ leaving, view, onClose }: { leaving: Leaving; view: DonorView; onClose: () => void }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const withdraw = useMutation(api.responses.withdraw);
  const answer = useMutation(api.responses.answerStillComing);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const responseId = view.myResponse.responseId;

  const confirm = async () => {
    setBusy(true);
    setFailure(null);
    try {
      if (leaving === 'stillComing') await answer({ responseId, answer: 'cant' });
      else await withdraw({ responseId });
      onClose();
    } catch (error) {
      setFailure(errorText(errorMessage(error), t, language));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={leaving !== null}
      onClose={onClose}
      title={t('alert.cantMakeIt')}
      footer={
        <View className="gap-s2">
          <Button label={t('alert.confirm')} onPress={() => void confirm()} loading={busy} block />
          <Button label={t('common.cancel')} variant="ghost" onPress={onClose} block />
        </View>
      }
    >
      <View className="gap-s4">
        <Text>{t('alert.cantMakeItConfirm')}</Text>
        {failure ? <Banner kind="error" text={failure} /> : null}
      </View>
    </Dialog>
  );
}

/** Declined or withdrew: what I answered, read-only. */
function Answered({ view }: { view: DonorView }) {
  const { t } = useTranslation();
  const reason = view.myResponse.state === 'declined' ? view.myResponse.declineReason : null;
  return (
    <View className="gap-s1 rounded-md bg-surface p-s4">
      <Text variant="bodyStrong">
        {t(view.myResponse.state === 'withdrew' ? 'alert.cantMakeIt' : 'alert.cantHelp')}
      </Text>
      {reason ? <Text tone="muted">{t(`alert.reason.${reason}`)}</Text> : null}
    </View>
  );
}

export default function RequestForYou() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ requestId: string; n?: string }>();
  const requestId = params.requestId as Id<'requests'>;
  const view = useLiveQuery(api.responses.getForDonor, { requestId });
  const markOpened = useMutation(api.responses.markOpened);
  const now = useNow(MINUTE);
  const mapView = useAppConfig()?.features.mapView ?? false;
  const [sheet, setSheet] = useState<'accept' | 'decline' | null>(null);
  const [leaving, setLeaving] = useState<Leaving>(null);
  const [reporting, setReporting] = useState(false);

  const opened = useRef<string | null>(null);
  useEffect(() => {
    if (opened.current === requestId) return;
    opened.current = requestId;
    const fromPush =
      params.n && NOTIFICATION_ID.test(params.n) ? { notificationId: params.n as Id<'notifications'> } : {};
    void markOpened({ requestId, ...fromPush }).catch(() => undefined);
  }, [requestId, params.n, markOpened]);

  // A volunteer merged this request into another (Q-076): my answer moved there, so the screen moves there too — with
  // the tapped notification, so opening it still counts as opened from the push.
  const movedTo = view && view.request.requestId !== requestId ? view.request.requestId : null;
  const tappedId = params.n;
  useEffect(() => {
    if (!movedTo) return;
    router.replace({
      pathname: '/alerts/[requestId]',
      params: { requestId: movedTo, ...(tappedId ? { n: tappedId } : {}) },
    });
  }, [movedTo, tappedId]);

  if (view === undefined) {
    return (
      <Screen title={t('alerts.title')}>
        <SkeletonCard />
        <SkeletonCard />
      </Screen>
    );
  }

  const { request, myResponse } = view;
  const answering =
    !request.closed && !view.blocked && (myResponse.state === 'notified' || myResponse.state === 'opened');
  const holding = !request.closed && myResponse.state === 'confirmed';
  const map =
    mapView && !request.closed
      ? () => router.push({ pathname: '/alerts/[requestId]/map', params: { requestId } })
      : undefined;
  const footer = answering ? (
    <View className="gap-s2">
      <Button label={t('alert.canHelp')} onPress={() => setSheet('accept')} block />
      <Button label={t('alert.cantHelp')} variant="secondary" onPress={() => setSheet('decline')} block />
    </View>
  ) : undefined;

  return (
    <Screen title={t('alerts.title')} practice={view.practice} footer={footer}>
      <View className="gap-s4">
        {request.closed ? <Banner kind="info" title={t('alerts.closedItem')} text={t('publicRequest.closed')} /> : null}
        {holding && myResponse.stillComingAsked ? (
          <StillComing view={view} onCant={() => setLeaving('stillComing')} />
        ) : null}
        {myResponse.state === 'confirmed' ? <Confirmed view={view} /> : null}
        {myResponse.state === 'standby' && !request.closed ? <Banner kind="info" text={t('alert.standby')} /> : null}
        {view.blocked && !request.closed ? <Banner kind="info" text={t('errors.ERR_BLOCKED')} /> : null}
        {!view.blocked && (myResponse.state === 'declined' || myResponse.state === 'withdrew') ? (
          <Answered view={view} />
        ) : null}
        <RequestDetails view={view} now={now} {...(map ? { onMap: map } : {})} />
        <Text variant="small" tone="muted">
          {t('common.notMedicalAdvice')}
        </Text>
        {holding && !myResponse.stillComingAsked ? (
          <Button label={t('alert.cantMakeIt')} variant="secondary" onPress={() => setLeaving('withdraw')} block />
        ) : null}
        <Button label={t('report.title')} icon={Flag} variant="ghost" size="sm" onPress={() => setReporting(true)} />
      </View>
      {reporting ? (
        <ReportSheet open subjectId={view.requesterId} requestId={requestId} onClose={() => setReporting(false)} />
      ) : null}
      {holding ? <LeaveDialog leaving={leaving} view={view} onClose={() => setLeaving(null)} /> : null}
      {answering ? (
        <>
          <AcceptSheet
            open={sheet === 'accept'}
            onClose={() => setSheet(null)}
            requestId={requestId}
            defaultCallMode={view.defaultCallMode}
          />
          <DeclineSheet open={sheet === 'decline'} onClose={() => setSheet(null)} requestId={requestId} />
        </>
      ) : null}
    </Screen>
  );
}

/** ERR_NOT_FOUND (not alerted, removed, other area) and other failures stay inside this screen. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const { t } = useTranslation();
  return (
    <Screen title={t('alerts.title')}>
      <ErrorState error={error} onRetry={() => void retry()} />
    </Screen>
  );
}
