/**
 * "Share my trip" (F-410, SCR-D08 items 3 and 4): the first time a sheet says who sees what and for how long, and asks
 * for the donor's agreement; then the trip starts from where the phone is. While it runs: until when, and **Stop
 * sharing**. How it ended stays on the screen. Sending the positions is `tripStore.ts`.
 */
import { api } from '@convex/_generated/api';
import { useMutation } from 'convex/react';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Banner, Button, Checkbox, Sheet, Text, useLanguage } from '@/components';
import { Navigation } from '@/components/icons';
import { currentPoint } from '@/features/places/currentPoint';
import { formatDhakaDeadline } from '@/lib/dates';
import { errorMessage, errorText } from '@/lib/errors';
import { useNow } from '@/lib/useNow';

import { beginTrip, forgetTrip, leaveScreen, resumeTrip } from './tripStore';
import { STOPS_WITH_SCREEN } from './tripWatch';
import { localDigits, type DonorMap } from './words';

const MINUTE = 60 * 1000;
type Share = NonNullable<DonorMap['share']>;

/** What the donor agrees to. Remounted each time it opens, so the box always starts unticked. */
function ConsentSheet({
  share,
  busy,
  failure,
  onStart,
  onClose,
}: {
  share: Share;
  busy: boolean;
  failure: string | null;
  onStart: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const language = useLanguage();
  const [agreed, setAgreed] = useState(false);
  const points = [
    t('trip.pointWho'),
    t('trip.pointWhat'),
    t('trip.pointStart', { meters: localDigits(share.tripStartHideMeters, language) }),
    t('trip.pointEnd', { minutes: localDigits(share.maxMinutes, language) }),
    t('trip.pointFree'),
  ];
  return (
    <Sheet
      open
      onClose={onClose}
      title={t('trip.consentTitle')}
      footer={
        <>
          {failure ? <Banner kind="error" text={failure} /> : null}
          <Button label={t('trip.start')} onPress={onStart} loading={busy} disabled={!agreed} block />
          <Button label={t('common.cancel')} variant="ghost" onPress={onClose} block />
        </>
      }
    >
      <View className="gap-s3">
        {points.map((point) => (
          <View key={point} className="flex-row gap-s2">
            <Text aria-hidden>•</Text>
            <Text className="flex-1">{point}</Text>
          </View>
        ))}
      </View>
      <Checkbox label={t('trip.agree')} checked={agreed} onChange={setAgreed} />
    </Sheet>
  );
}

function Sharing({ trip }: { trip: NonNullable<DonorMap['trip']> }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const now = useNow(MINUTE);
  const stopTrip = useMutation(api.trips.stop);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const stop = async () => {
    setBusy(true);
    setFailure(null);
    try {
      // This phone stops first, whatever the connection does.
      await forgetTrip();
      await stopTrip({ tripId: trip.tripId });
    } catch (error) {
      setFailure(errorText(errorMessage(error), t, language));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View className="gap-s3">
      <Banner
        kind="success"
        title={t('trip.sharing')}
        text={t('trip.until', { time: formatDhakaDeadline(trip.endsAt, now, language) })}
      />
      {STOPS_WITH_SCREEN ? <Banner kind="warning" text={t('trip.keepOpen')} /> : null}
      {failure ? <Banner kind="error" text={failure} /> : null}
      <Button label={t('trip.stop')} variant="danger" loading={busy} onPress={() => void stop()} block />
    </View>
  );
}

export function TripPanel({ view }: { view: DonorMap }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const startTrip = useMutation(api.trips.start);
  const stopTrip = useMutation(api.trips.stop);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const { trip, arrived } = view;
  // Once they have arrived there is nothing left to share.
  const share = arrived ? null : view.share;
  const tripId = trip?.tripId ?? null;

  // The trip ended while the screen was open: say so.
  const [shown, setShown] = useState(tripId);
  const [ended, setEnded] = useState(false);
  if (tripId !== shown) {
    setShown(tripId);
    setEnded(tripId === null);
  }
  // Opened during a trip: this phone goes on with its own. Ended: it stops at once, not at the next position.
  const before = useRef<string | null>(null);
  useEffect(() => {
    const was = before.current;
    before.current = tripId;
    if (tripId && was !== tripId) {
      void resumeTrip(tripId, { title: t('trip.noticeTitle'), body: t('trip.noticeBody') }).catch(() => undefined);
    } else if (!tripId && was) {
      void forgetTrip();
    }
  }, [tripId, t]);
  useEffect(() => () => void leaveScreen(), []);

  const start = async (consent: boolean) => {
    if (!share) return;
    setBusy(true);
    setFailure(null);
    try {
      const point = await currentPoint(true);
      if (typeof point === 'string') {
        setFailure(t(point === 'refused' ? 'trip.refused' : 'trip.notFound'));
        return;
      }
      const started = await startTrip({
        requestId: view.requestId,
        lang: language,
        ...(consent ? { consent: true as const } : {}),
      });
      const { kind, lat, lng } = view.place;
      const { updateSec, tripArriveMeters, tripStartHideMeters } = share;
      try {
        await beginTrip(
          {
            ...started,
            start: point,
            hospital: kind === 'hospital' ? { lat, lng } : null,
            updateSec,
            tripArriveMeters,
            tripStartHideMeters,
          },
          { title: t('trip.noticeTitle'), body: t('trip.noticeBody') },
        );
      } catch {
        // This phone can't follow itself: no trip that shows nothing.
        await forgetTrip();
        await stopTrip({ tripId: started.tripId });
        setFailure(t('trip.notFound'));
        return;
      }
      setAsking(false);
    } catch (error) {
      setFailure(errorText(errorMessage(error), t, language));
    } finally {
      setBusy(false);
    }
  };

  if (trip) return <Sharing trip={trip} />;
  if (!arrived && !ended && !share) return null;
  const open = () => {
    setFailure(null);
    if (share?.consented) void start(false);
    else setAsking(true);
  };
  return (
    <View className="gap-s3">
      {arrived ? <Banner kind="success" text={t('trip.ended.arrived')} /> : null}
      {ended && !arrived ? <Banner kind="info" text={t('trip.ended.other')} /> : null}
      {share ? (
        <View className="gap-s2">
          <Text>{t('trip.why')}</Text>
          {failure && !asking ? <Banner kind="error" text={failure} /> : null}
          <Button label={t('trip.share')} icon={Navigation} loading={busy} onPress={open} block />
        </View>
      ) : null}
      {share && asking ? (
        <ConsentSheet
          share={share}
          busy={busy}
          failure={failure}
          onStart={() => void start(true)}
          onClose={() => setAsking(false)}
        />
      ) : null}
    </View>
  );
}
