/**
 * SCR-D07 · "Make sure alerts reach you" · `/donor/alert-guide` (F-304, Q-055). Two checks — notifications allowed,
 * this device registered — each ✅, or ⚠ "Not yet" with the way to fix it; on Android the phone brand's steps for the
 * battery saver with "Open settings" (the app's own settings page); and "Send me a test alert" (NTF-18, 3 an hour).
 * An iPhone or iPad browser outside the Home Screen app gets the "Add to Home Screen" note instead of the checks.
 * Loaded on demand (`lazyScreens`): it is not on the emergency path.
 */
import { api } from '@convex/_generated/api';
import { useMutation } from 'convex/react';
import { useState, type ReactNode } from 'react';
import { Linking, Platform, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Banner, Button, Screen, Text, useLanguage } from '@/components';
import { BatteryCharging, CircleCheck, Send, Settings, TriangleAlert } from '@/components/icons';
import { toBanglaDigits } from '@/lib/dates';
import { errorMessage, type ErrorMessage } from '@/lib/errors';
import { colors } from '@/theme/tokens';

import { guideBrand, guideStepKeys } from './brand';
import { needsHomeScreen } from './device';
import { useDeviceRegistered, useEnablePush, usePushPermission } from './usePush';

function Check({ done, label, children }: { done: boolean; label: string; children?: ReactNode }) {
  const { t } = useTranslation();
  const Icon = done ? CircleCheck : TriangleAlert;
  return (
    <View className="gap-s3 rounded-md border border-line bg-app p-s4">
      <View className="flex-row items-center gap-s3">
        <Icon size={24} color={done ? colors.status.success : colors.status.warning} aria-hidden />
        <Text variant="bodyStrong" className="flex-1">
          {label}
        </Text>
        {done ? null : (
          <Text variant="small" tone="warning">
            {t('alertGuide.notYet')}
          </Text>
        )}
      </View>
      {done ? null : children}
    </View>
  );
}

const openSettings = () => void Linking.openSettings().catch(() => undefined);

/** The phone's own brand and maker (Android only; React Native fills `Platform.constants`). */
function phoneBrand() {
  const constants = Platform.constants as { Brand?: string; Manufacturer?: string };
  return guideBrand(constants.Brand, constants.Manufacturer);
}

function BatterySteps() {
  const { t, i18n } = useTranslation();
  const language = useLanguage();
  const [brand] = useState(phoneBrand);
  const steps = guideStepKeys(brand, (key) => i18n.exists(key));
  return (
    <View className="gap-s4 rounded-md border border-line bg-app p-s4">
      <View className="flex-row items-center gap-s3">
        <BatteryCharging size={24} color={colors.brand.navy} aria-hidden />
        <Text variant="heading" accessibilityRole="header" className="flex-1">
          {t('alertGuide.battery')}
        </Text>
      </View>
      <View className="gap-s3">
        {steps.map((key, index) => (
          <View key={key} className="flex-row items-start gap-s3">
            <View className="h-7 w-7 items-center justify-center rounded-pill bg-brand-primarySoft" aria-hidden>
              <Text variant="small" tone="brand">
                {language === 'bn' ? toBanglaDigits(String(index + 1)) : String(index + 1)}
              </Text>
            </View>
            <Text className="flex-1">{t(key)}</Text>
          </View>
        ))}
      </View>
      <Button label={t('alertGuide.openSettings')} variant="secondary" icon={Settings} onPress={openSettings} />
    </View>
  );
}

export function AlertGuideScreen() {
  const { t } = useTranslation();
  const [permission, setPermission] = usePushPermission();
  const registered = useDeviceRegistered(permission);
  const enablePush = useEnablePush();
  const sendTest = useMutation(api.push.sendTest);
  const [working, setWorking] = useState(false);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [failure, setFailure] = useState<ErrorMessage | null>(null);
  const android = Platform.OS === 'android';
  const homeScreen = needsHomeScreen();

  // "Fix": the OS or browser question while it may still be shown; on Android, once it may not, the app's settings.
  const allow = async () => {
    if (permission === 'blocked') return openSettings();
    setWorking(true);
    setPermission(await enablePush());
    setWorking(false);
  };
  // Registering again (notifications are allowed): `useEnablePush` skips the question and sends this device.
  const register = async () => {
    setWorking(true);
    await enablePush();
    setWorking(false);
  };
  const test = async () => {
    setSending(true);
    setSent(false);
    setFailure(null);
    try {
      await sendTest({});
      setSent(true);
    } catch (error) {
      setFailure(errorMessage(error));
    } finally {
      setSending(false);
    }
  };

  const checks = permission !== null && permission !== 'unavailable';
  return (
    <Screen title={t('alertGuide.title')}>
      {homeScreen ? <Banner kind="info" text={t('alertGuide.ios')} /> : null}
      {checks ? (
        <View className="gap-s3">
          <Check done={permission === 'granted'} label={t('alertGuide.notifications')}>
            {permission === 'blocked' && !android ? (
              <Text>{t('alertGuide.webBlocked')}</Text>
            ) : (
              <Button
                label={t('donor.alertsFix')}
                variant="secondary"
                size="sm"
                loading={working}
                className="self-start"
                onPress={() => void allow()}
              />
            )}
          </Check>
          {permission !== 'granted' || registered !== null ? (
            <Check done={registered === true} label={t('alertGuide.registered')}>
              {permission === 'granted' ? (
                <Button
                  label={t('common.retry')}
                  variant="secondary"
                  size="sm"
                  loading={working}
                  className="self-start"
                  onPress={() => void register()}
                />
              ) : null}
            </Check>
          ) : null}
        </View>
      ) : null}
      {android ? <BatterySteps /> : null}
      <View className="gap-s3">
        <Button label={t('alertGuide.test')} icon={Send} block loading={sending} onPress={() => void test()} />
        {sent ? <Banner kind="success" text={t('alertGuide.testSent')} /> : null}
        {failure ? <Banner kind="error" text={t(failure.key, failure.params ?? {})} /> : null}
      </View>
    </Screen>
  );
}
