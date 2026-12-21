/**
 * SCR-D08 · Where to go · `/alerts/[requestId]/map` (F-409, F-410, Q-096) — the hospital for every alerted donor (or
 * the thana's circle when the family named no listed one), Directions for a confirmed donor, "Show where I am" (read
 * once per tap, used on this phone only) and **Share my trip** (`TripPanel`).
 * Not alerted, or `features.mapView` off → "not found" (the route); closed meanwhile → `alerts.closedItem`.
 */
import { api } from '@convex/_generated/api';
import type { Id } from '@convex/_generated/dataModel';
import { distanceKm } from '@convex/rules/places';
import { useLocalSearchParams, type Href } from 'expo-router';
import { useMemo, useState } from 'react';
import { Linking, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Banner, Button, Screen, SkeletonCard, Text, useLanguage } from '@/components';
import { LocateFixed, Navigation } from '@/components/icons';
import { directionsUrl } from '@/features/alerts/links';
import { distanceWords } from '@/features/alerts/words';
import { currentPoint, type Point } from '@/features/places/currentPoint';
import { useLiveQuery } from '@/lib/useLiveQuery';

import { usePicking } from './canvas';
import { MapCredit } from './MapCredit';
import { MapPanel } from './MapPanel';
import { placeMark, type Mark } from './marks';
import { MarkIcon } from './Pins';
import { TripPanel } from './TripPanel';
import type { DonorMap } from './words';

/** One decimal, as the server's distances. */
const shortKm = (km: number) => Math.round(km * 10) / 10;

function Place({ view }: { view: DonorMap }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const { place, km, confirmed } = view;
  const name = place.name[language] || place.area[language];
  const area = place.area[language];
  const where = [area !== name ? area : null, km !== null ? distanceWords(km, language, t) : null];
  return (
    <View className="gap-s3 rounded-md border border-line bg-app p-s4">
      <View className="flex-row items-center gap-s3">
        <MarkIcon kind={place.kind} size={40} />
        <View className="min-w-0 flex-1 gap-s1">
          <Text variant="heading">{name}</Text>
          {where.some(Boolean) ? <Text tone="muted">{where.filter(Boolean).join(' · ')}</Text> : null}
        </View>
      </View>
      {place.kind === 'area' ? <Text>{t('map.areaOnly')}</Text> : null}
      {confirmed ? (
        <Button
          label={t('alert.directions')}
          icon={Navigation}
          variant="secondary"
          onPress={() =>
            void Linking.openURL(directionsUrl(place.kind === 'hospital' ? place : null, place.name.en, place.area.en))
          }
          block
        />
      ) : null}
    </View>
  );
}

/** "Show where I am": once per tap, on this phone only; the distance says in words what the map shows. */
function WhereIAm({ place, me, onMe }: { place: Point; me: Point | null; onMe: (point: Point) => void }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<'refused' | 'notFound' | null>(null);

  const show = async () => {
    setBusy(true);
    setProblem(null);
    const point = await currentPoint(true);
    if (typeof point === 'string') setProblem(point);
    else onMe(point);
    setBusy(false);
  };

  return (
    <View className="gap-s2">
      {me ? (
        <View accessibilityLiveRegion="polite" className="flex-row items-center gap-s3 rounded-md bg-surface p-s4">
          <MarkIcon kind="me" />
          <Text variant="bodyStrong" className="min-w-0 flex-1">
            {`${t('map.youAreHere')} · ${distanceWords(shortKm(distanceKm(me, place)), language, t)}`}
          </Text>
        </View>
      ) : null}
      {problem ? <Banner kind="warning" text={t(problem === 'refused' ? 'trip.refused' : 'trip.notFound')} /> : null}
      <Button
        label={t('map.showMe')}
        icon={LocateFixed}
        variant="secondary"
        loading={busy}
        onPress={() => void show()}
        block
      />
      <Text variant="small" tone="muted">
        {t('map.showMeNote')}
      </Text>
    </View>
  );
}

export function DonorMapScreen() {
  const { t } = useTranslation();
  const language = useLanguage();
  const { requestId } = useLocalSearchParams<{ requestId: string }>();
  // Errors (not found) go to the route's error screen.
  const view = useLiveQuery(api.maps.forDonor, { requestId: requestId as Id<'requests'> });
  const [me, setMe] = useState<Point | null>(null);
  const { selected, picks, pick } = usePicking();

  const place = view?.place;
  const marks = useMemo((): Mark[] => {
    if (!place) return [];
    const own: Mark[] = me ? [{ key: 'me', kind: 'me', lat: me.lat, lng: me.lng, text: '' }] : [];
    return [placeMark(place, language), ...own];
  }, [place, me, language]);

  return (
    <Screen
      title={t('map.placeTitle')}
      practice={view?.practice ?? false}
      backHref={`/alerts/${requestId}` as Href}
      pinned={
        view ? (
          <MapPanel
            marks={marks}
            selected={selected}
            picks={picks}
            onSelect={pick}
            fit={me ? `${me.lat},${me.lng}` : ''}
          />
        ) : undefined
      }
    >
      {view === undefined ? <SkeletonCard /> : null}
      {view === null ? <Banner kind="info" title={t('alerts.closedItem')} text={t('publicRequest.closed')} /> : null}
      {view ? (
        <>
          <Place view={view} />
          <TripPanel view={view} />
          <WhereIAm place={view.place} me={me} onMe={setMe} />
          <MapCredit />
        </>
      ) : null}
    </Screen>
  );
}
