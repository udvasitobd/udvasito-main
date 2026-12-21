/**
 * SCR-D01 · Donate tab. No donor profile → the intro and "Become a donor". With a profile → the status card
 * (Available / Paused / Not available — Paused opens the pause sheet, and tapping it again changes the date —
 * eligibility, why requests are not arriving yet, and "Still available to donate?" with a one-tap "Yes" while
 * `features.reminders` is on, Q-084), Requests for you (with the number waiting for an answer), alert
 * health ("Alerts may not reach you" + Fix → the alert guide), the alert guide itself, alert & privacy settings
 * (SCR-D05, Q-087 — while the profile is hidden, a banner says so and leads there), donation history (while
 * `features.donorHistory` is on, Q-083) and a way back into donor setup.
 */
import { api } from '@convex/_generated/api';
import { dhakaDate, dhakaMidnight } from '@convex/rules/time';
import { useMutation, useQuery } from 'convex/react';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import {
  Banner,
  Button,
  ChoiceGroup,
  ListGroup,
  ListRow,
  Screen,
  SkeletonCard,
  Text,
  useLanguage,
  useToast,
} from '@/components';
import { Bell, BellRing, Check, Droplet, History, Pencil, SlidersHorizontal } from '@/components/icons';
import { availabilityText, EligibilityLine, NotLiveBanner, type Availability } from '@/features/donor/DonorStatus';
import { PauseSheet } from '@/features/donor/PauseSheet';
import { needsHomeScreen, pushAvailable } from '@/features/push/device';
import { useDeviceRegistered, usePushPermission } from '@/features/push/usePush';
import { useAppConfig } from '@/lib/appConfig';
import { errorMessage } from '@/lib/errors';
import { colors } from '@/theme/tokens';

function Intro() {
  const { t } = useTranslation();
  return (
    <View className="gap-s6 py-s4">
      <View className="items-center">
        <View className="h-24 w-24 items-center justify-center rounded-pill bg-brand-primarySoft" aria-hidden>
          <Droplet size={48} color={colors.brand.primary} fill={colors.brand.primary} />
        </View>
      </View>
      <Text variant="title" accessibilityRole="header" className="text-center">
        {t('donor.intro.title')}
      </Text>
      <View className="gap-s4">
        {[t('donor.intro.b1'), t('donor.intro.b2'), t('donor.intro.b3')].map((text) => (
          <View key={text} className="flex-row items-start gap-s3">
            <Check size={22} color={colors.status.success} strokeWidth={3} aria-hidden style={{ marginTop: 2 }} />
            <Text className="flex-1">{text}</Text>
          </View>
        ))}
      </View>
      <Button label={t('donor.intro.cta')} block onPress={() => router.push('/donor/setup')} />
    </View>
  );
}

/**
 * SCR-D01 point 3: notifications not allowed, or this device not registered → "Alerts may not reach you" with "Fix",
 * which opens the alert guide (SCR-D07, Q-055). Hidden where push is unavailable.
 */
function AlertsHealth() {
  const { t } = useTranslation();
  const [permission] = usePushPermission();
  const registered = useDeviceRegistered(permission);
  if (permission !== 'ask' && permission !== 'blocked' && registered !== false) return null;
  return (
    <Banner
      kind="warning"
      text={t('donor.alertsOff')}
      action={
        <Button
          label={t('donor.alertsFix')}
          variant="secondary"
          size="sm"
          onPress={() => router.push('/donor/alert-guide')}
        />
      }
    />
  );
}

export default function DonateTab() {
  const { t } = useTranslation();
  const language = useLanguage();
  const toast = useToast();
  const mine = useQuery(api.donors.getMine);
  const inbox = useQuery(api.responses.inbox);
  const historyOn = useAppConfig()?.features.donorHistory === true;
  const [failure, setFailure] = useState<string | null>(null);
  const [pausing, setPausing] = useState(false);
  // Optimistic: the control moves at once and moves back if the server refuses (SCR-D01 states). A pause shows its
  // date at once; the server sets the exact end (that morning).
  const setAvailability = useMutation(api.donors.setAvailability).withOptimisticUpdate(
    (store, { availability, pausedUntil }) => {
      const current = store.getQuery(api.donors.getMine, {});
      if (current) {
        const until = availability === 'paused' && pausedUntil ? dhakaMidnight(pausedUntil) : null;
        store.setQuery(
          api.donors.getMine,
          {},
          { ...current, askStillAvailable: false, donor: { ...current.donor, availability, pausedUntil: until } },
        );
      }
    },
  );
  // "Yes, still available": the question goes at once and comes back if the server refuses.
  const confirmStillAvailable = useMutation(api.donors.confirmStillAvailable).withOptimisticUpdate((store) => {
    const current = store.getQuery(api.donors.getMine, {});
    if (current) store.setQuery(api.donors.getMine, {}, { ...current, askStillAvailable: false });
  });

  const fail = (error: unknown) => {
    const message = errorMessage(error);
    const text = t(message.key, message.params ?? {});
    setFailure(text);
    toast.show(text);
  };

  const change = async (availability: Availability, pausedUntil?: string) => {
    setFailure(null);
    try {
      await setAvailability(pausedUntil === undefined ? { availability } : { availability, pausedUntil });
    } catch (error) {
      fail(error);
    }
  };

  const stillAvailable = async () => {
    setFailure(null);
    try {
      await confirmStillAvailable({});
      toast.show(t('donor.stillAvailable.done'));
    } catch (error) {
      fail(error);
    }
  };

  if (mine === undefined) {
    return (
      <Screen root>
        <SkeletonCard />
        <SkeletonCard />
      </Screen>
    );
  }
  if (mine === null) {
    return (
      <Screen root>
        <Intro />
      </Screen>
    );
  }

  const { availability, pausedUntil } = mine.donor;
  return (
    <Screen root>
      <Text variant="title" accessibilityRole="header">
        {t('tabs.donate')}
      </Text>
      <NotLiveBanner reasons={mine.notLiveReasons} returnTo="/donor" />
      {mine.donor.hidden ? (
        <Banner
          kind="info"
          text={t('donorSettings.hideConfirm')}
          action={
            <Button
              label={t('donorSettings.title')}
              variant="secondary"
              size="sm"
              onPress={() => router.push('/donor/settings')}
            />
          }
        />
      ) : null}
      <View className="gap-s4 rounded-md border border-line bg-app p-s4">
        <ChoiceGroup<Availability>
          label={t('donor.availability')}
          value={availability}
          options={[
            { value: 'available', label: t('donor.available') },
            { value: 'paused', label: t('donor.pausedChoice') },
            { value: 'unavailable', label: t('donor.unavailable') },
          ]}
          onChange={(value) => (value === 'paused' ? setPausing(true) : void change(value))}
        />
        {availability === 'paused' ? (
          <Text variant="bodyStrong">{availabilityText(mine.donor, t, language)}</Text>
        ) : null}
        {failure ? <Banner kind="error" text={failure} /> : null}
        <EligibilityLine eligibleFrom={mine.eligibleFrom} />
        {mine.askStillAvailable && availability === 'available' ? (
          <Banner
            kind="info"
            title={t('donor.stillAvailable.title')}
            text={t('donor.stillAvailable.body')}
            action={
              <Button
                label={t('donor.stillAvailable.yes')}
                variant="secondary"
                size="sm"
                onPress={() => void stillAvailable()}
              />
            }
          />
        ) : null}
      </View>
      {pausing ? (
        <PauseSheet
          open
          current={availability === 'paused' && pausedUntil !== null ? dhakaDate(pausedUntil) : null}
          onClose={() => setPausing(false)}
          onPause={(until) => change('paused', until)}
        />
      ) : null}
      <AlertsHealth />
      <ListGroup>
        <ListRow
          label={t('alerts.title')}
          icon={Bell}
          badge={inbox?.needsAnswer.length ?? 0}
          onPress={() => router.push('/alerts')}
        />
        {pushAvailable || needsHomeScreen() ? (
          <ListRow label={t('alertGuide.title')} icon={BellRing} onPress={() => router.push('/donor/alert-guide')} />
        ) : null}
        <ListRow
          label={t('donorSettings.title')}
          icon={SlidersHorizontal}
          onPress={() => router.push('/donor/settings')}
        />
        {historyOn ? (
          <ListRow label={t('donorHistory.title')} icon={History} onPress={() => router.push('/donor/history')} />
        ) : null}
        <ListRow label={t('donor.edit')} icon={Pencil} onPress={() => router.push('/donor/setup')} />
      </ListGroup>
    </Screen>
  );
}
