/**
 * SCR-P08 · Download (Q-014, Q-073). Android: the APK button, its version, size and date, the four install steps and
 * the SHA-256 checksum — all of it only once `settings.apkUrl` is set. iPhone: "Add to Home Screen". Computer: an
 * "Install the web app" button, only while the browser offers installing. In the Android app only the Android part
 * shows (More → Download appears there once `apkUrl` is set; before that, a link to /download leads to the start).
 * A public page, loaded on demand.
 */
import type { ReactNode } from 'react';
import { Redirect } from 'expo-router';
import { Linking, Platform, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Button, Screen, Text, useLanguage } from '@/components';
import { Download, Smartphone, type LucideIcon } from '@/components/icons';
import { Monitor, Share } from '@/components/lazyIcons';
import { TextLink } from '@/components/TextLink';
import { LoadingScreen } from '@/features/account/Gate';
import { useAppConfig } from '@/lib/appConfig';
import { formatCalendarDate, toBanglaDigits } from '@/lib/dates';
import { useInstallOffer } from '@/lib/installPrompt';
import { colors } from '@/theme/tokens';

const ANDROID_STEPS = ['download.step1', 'download.step2', 'download.step3', 'download.step4'] as const;
const IPHONE_STEPS = ['download.iphoneStep1', 'download.iphoneStep2', 'download.iphoneStep3'] as const;

/** Phones and tablets get the Android and iPhone guides; "Computer" is for the rest. */
function onComputer(): boolean {
  return typeof navigator !== 'undefined' && !/Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
}

function Card({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children: ReactNode }) {
  return (
    <View className="gap-s3 rounded-md border border-line bg-app p-s4">
      <View className="flex-row items-center gap-s3">
        <View className="h-12 w-12 items-center justify-center rounded-pill bg-brand-primarySoft">
          <Icon size={24} color={colors.brand.primary} aria-hidden />
        </View>
        <Text variant="heading">{title}</Text>
      </View>
      {children}
    </View>
  );
}

function Steps({ items }: { items: readonly string[] }) {
  const language = useLanguage();
  return (
    <View role="list" className="gap-s2">
      {items.map((text, index) => (
        <View key={text} role="listitem" className="flex-row gap-s3">
          <Text variant="bodyStrong" tone="brand" aria-hidden className="min-w-[20px]">
            {language === 'bn' ? toBanglaDigits(String(index + 1)) : String(index + 1)}
          </Text>
          <Text className="flex-1">{text}</Text>
        </View>
      ))}
    </View>
  );
}

export function DownloadScreen() {
  const { t } = useTranslation();
  const language = useLanguage();
  const config = useAppConfig();
  const { install } = useInstallOffer();
  const web = Platform.OS === 'web';
  const digits = (text: string) => (language === 'bn' ? toBanglaDigits(text) : text);

  const apk = config?.apkUrl ? config : null;
  const meta =
    apk && apk.apkSizeMb > 0 && apk.apkDate !== ''
      ? t('download.apkMeta', {
          version: digits(apk.latestAppVersion),
          size: `${digits(String(apk.apkSizeMb))} MB`,
          date: formatCalendarDate(apk.apkDate, language),
        })
      : null;

  // The Android app has nothing to show here until the APK link is set.
  if (!web && config === undefined) return <LoadingScreen />;
  if (!web && !apk) return <Redirect href="/" />;

  return (
    <Screen title={t('download.title')} backHref="/">
      {apk ? (
        <Card icon={Smartphone} title={t('download.android')}>
          <Button
            icon={Download}
            label={t('download.apk')}
            block
            onPress={() => void Linking.openURL(apk.apkUrl).catch(() => undefined)}
          />
          {meta ? (
            <Text variant="small" tone="muted">
              {meta}
            </Text>
          ) : null}
          <Steps items={ANDROID_STEPS.map((key) => t(key))} />
          {apk.apkSha256 ? (
            <View className="gap-s1">
              <Text variant="small" tone="muted">
                {t('download.checksum')}
              </Text>
              <Text variant="small" selectable className="font-mono" style={{ fontFamily: 'monospace' }}>
                {apk.apkSha256}
              </Text>
            </View>
          ) : null}
          {web ? (
            <View className="flex-row">
              <TextLink href="/home">{t('update.useWeb')}</TextLink>
            </View>
          ) : null}
        </Card>
      ) : null}

      {web ? (
        <Card icon={Share} title={t('download.iphone')}>
          <Steps items={IPHONE_STEPS.map((key) => t(key))} />
          <Text variant="small" tone="muted">
            {t('alertGuide.ios')}
          </Text>
        </Card>
      ) : null}

      {web && install && onComputer() ? (
        <Card icon={Monitor} title={t('download.computer')}>
          <Button icon={Download} label={t('download.install')} block onPress={() => void install()} />
        </Card>
      ) : null}
    </Screen>
  );
}
