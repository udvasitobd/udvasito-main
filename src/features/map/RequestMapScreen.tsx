/**
 * SCR-M11 · Donors near you · `/request/[id]/map` (F-409, F-410, Q-096) — the owner's map of their open request: who
 * said yes (live: first name and thana, or their latest position during a trip they share) and how many donors per
 * thana could give today (`maps.ready`: read when the screen opens and on **Update the numbers**, not live).
 * Not the owner's, or `features.mapView` off → "not found" (the route); closed meanwhile → `alerts.closedItem`.
 */
import { api } from '@convex/_generated/api';
import type { Id } from '@convex/_generated/dataModel';
import { useConvex } from 'convex/react';
import { useLocalSearchParams, type Href } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Banner, Button, Screen, SkeletonCard, Text, useLanguage } from '@/components';
import { RefreshCw } from '@/components/icons';
import { distanceWords } from '@/features/alerts/words';
import { errorMessage, errorText } from '@/lib/errors';
import { useLiveQuery } from '@/lib/useLiveQuery';
import { useNow } from '@/lib/useNow';

import { usePicking } from './canvas';
import { FactList, type Fact } from './FactList';
import { MapCredit } from './MapCredit';
import { MapPanel } from './MapPanel';
import { countMarks, donorMarkKey, donorMarks, placeMark } from './marks';
import { donorWords, readyWords, type MapDonor, type ReadyMap } from './words';

const MINUTE = 60 * 1000;

/** `maps.ready`, read now and whenever `refresh` is called; a failed read keeps the last numbers. */
function useReady(requestId: Id<'requests'>) {
  const convex = useConvex();
  const [ready, setReady] = useState<ReadyMap | null | undefined>(undefined);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<unknown>(null);

  // Asked again by **Update the numbers**.
  const [asked, setAsked] = useState(0);
  useEffect(() => {
    let current = true;
    const done = (failure: unknown) => {
      if (!current) return;
      setError(failure);
      setBusy(false);
    };
    convex.query(api.maps.ready, { requestId }).then((answer) => {
      if (current) setReady(answer);
      done(null);
    }, done);
    return () => {
      current = false;
    };
  }, [convex, requestId, asked]);

  const refresh = () => {
    setBusy(true);
    setAsked((times) => times + 1);
  };
  return { ready, busy, error, refresh };
}

type Picking = { selected: string | null; onSelect: (mark: string) => void };

/** Thanas with donors who could give today, nearest first, or why there are none to show. */
function ReadyToday({ ready, ...picking }: { ready: ReadyMap } & Picking) {
  const { t } = useTranslation();
  const language = useLanguage();
  if (!ready.searching) return null;
  if (ready.notSure) return <Banner kind="info" text={t('map.notSure')} />;
  if (ready.areas.length === 0) return <Banner kind="info" text={t('map.none')} />;
  const facts = ready.areas.map((area): Fact => ({
    key: area.placeId,
    kind: 'count',
    mark: `count:${area.placeId}`,
    title: area.name[language],
    detail: `${readyWords(area.count, ready.fewerThan, language, t)} · ${distanceWords(area.km, language, t)}`,
  }));
  return (
    <View className="gap-s2">
      <FactList title={t('map.ready')} facts={facts} {...picking} />
      <Text variant="small" tone="muted">
        {t('map.readyNote')}
      </Text>
    </View>
  );
}

function SaidYes({ donors, ...picking }: { donors: readonly MapDonor[] } & Picking) {
  const { t } = useTranslation();
  const language = useLanguage();
  const now = useNow(MINUTE);
  const facts = donors.map((donor): Fact => ({
    key: donor.responseId,
    kind: donor.trip?.position ? 'trip' : 'donor',
    mark: donorMarkKey(donor),
    ...donorWords(donor, now, language, t),
  }));
  return <FactList title={t('map.yourDonors')} facts={facts} {...picking} />;
}

export function RequestMapScreen() {
  const { t } = useTranslation();
  const language = useLanguage();
  const { id } = useLocalSearchParams<{ id: string }>();
  const requestId = id as Id<'requests'>;
  // Errors (not found) go to the route's error screen.
  const donors = useLiveQuery(api.maps.donors, { requestId });
  const { ready, busy, error, refresh } = useReady(requestId);
  const closed = donors === null || ready === null;
  const loading = !closed && (donors === undefined || (ready === undefined && !error));
  const { selected, picks, pick } = usePicking();

  const marks = useMemo(
    () =>
      ready
        ? [
            placeMark(ready.place, language),
            ...countMarks(ready.areas, ready.fewerThan, language),
            ...donorMarks(donors ?? []),
          ]
        : [],
    [ready, donors, language],
  );
  const picking = { selected, onSelect: pick };

  return (
    <Screen
      title={t('map.title')}
      practice={ready?.practice ?? false}
      backHref={`/request/${requestId}` as Href}
      pinned={closed || loading || !ready ? undefined : <MapPanel marks={marks} {...picking} picks={picks} />}
    >
      {closed ? <Banner kind="info" title={t('alerts.closedItem')} text={t('publicRequest.closed')} /> : null}
      {loading ? <SkeletonCard /> : null}
      {!closed && donors ? <SaidYes donors={donors} {...picking} /> : null}
      {!closed && ready ? <ReadyToday ready={ready} {...picking} /> : null}
      {closed || !error ? null : <Banner kind="error" text={errorText(errorMessage(error), t, language)} />}
      {closed || loading || (ready && (!ready.searching || ready.notSure)) ? null : (
        <Button label={t('map.refresh')} icon={RefreshCw} variant="secondary" loading={busy} onPress={refresh} block />
      )}
      {closed || loading || !ready ? null : <MapCredit />}
    </Screen>
  );
}
