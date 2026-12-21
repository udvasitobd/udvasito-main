/**
 * SCR-M01 item 7a · "Get the app" (F-1006, US-X07, Q-094; Home loads it on the web while `features.installPrompts`
 * is on, as its own chunk — it is not part of the start-up bundle). Offers
 * the one install that fits this browser — iPhone: "Add to Home Screen" (alerts need it); Android while the APK link
 * is set: the Android app; Chrome / Edge: the browser's install dialog — and never inside the installed web app.
 * "Not now" hides it on this browser for good.
 */
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Button, Text } from '@/components';
import { Download } from '@/components/icons';
import { useAppConfig } from '@/lib/appConfig';
import { dismissInstallCard, installCardDismissed, installKind, webDevice } from '@/lib/installCard';
import { useInstallOffer } from '@/lib/installPrompt';
import { colors } from '@/theme/tokens';

const WHY = { ios: 'alertGuide.ios', apk: 'install.apkWhy', browser: 'install.webWhy' } as const;

export function InstallCard() {
  const { t } = useTranslation();
  const config = useAppConfig();
  const { install } = useInstallOffer();
  const [hidden, setHidden] = useState(installCardDismissed);
  if (hidden || !config) return null;
  const kind = installKind({ ...webDevice(), apk: Boolean(config.apkUrl), offer: install !== null });
  if (!kind) return null;
  return (
    <View className="gap-s3 rounded-md border border-line bg-app p-s4">
      <View className="flex-row items-center gap-s3">
        <Download size={24} color={colors.brand.primary} aria-hidden />
        <Text variant="heading" className="flex-1">
          {t('download.title')}
        </Text>
      </View>
      <Text>{t(WHY[kind])}</Text>
      <View className="flex-row flex-wrap gap-s2">
        {kind === 'apk' ? (
          <Button label={t('download.apk')} size="sm" onPress={() => router.push('/download')} />
        ) : null}
        {kind === 'browser' && install ? <Button label={t('download.install')} size="sm" onPress={install} /> : null}
        <Button
          label={t('install.notNow')}
          variant="ghost"
          size="sm"
          onPress={() => {
            dismissInstallCard();
            setHidden(true);
          }}
        />
      </View>
    </View>
  );
}
