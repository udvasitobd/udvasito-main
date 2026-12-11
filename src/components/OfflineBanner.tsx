/**
 * CMP-OfflineBanner — sticky top banner while offline, with how many actions wait in the outbox (F-207) and, once the
 * connection had been up, "Last updated hh:mm": the data on screen is the last the server sent (specs §1.4).
 */
import { useNetworkState } from 'expo-network';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useLastUpdated } from '@/lib/connection';
import { formatDhakaDeadline } from '@/lib/dates';
import { intlLocale } from '@/lib/language';
import { useOutboxCount } from '@/lib/outbox';
import { useNow } from '@/lib/useNow';
import { colors } from '@/theme/tokens';

import { WifiOff } from './icons';
import { Text, useLanguage } from './Text';

const MINUTE_MS = 60 * 1000;

/** "Last updated 2:05 PM" (or with the date once the day has changed). Mounted only while offline. */
function LastUpdated({ at }: { at: number }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const now = useNow(MINUTE_MS);
  return (
    <Text variant="small" tone="muted">
      {t('common.lastUpdated', { time: formatDhakaDeadline(at, now, language) })}
    </Text>
  );
}

export function OfflineBanner() {
  const { t } = useTranslation();
  const language = useLanguage();
  const network = useNetworkState();
  const pending = useOutboxCount();
  const droppedAt = useLastUpdated();
  // `isInternetReachable` can be null while unknown — only show the banner when we know we're offline.
  const offline = network.isConnected === false || network.isInternetReachable === false;
  if (!offline) return null;
  const count = new Intl.NumberFormat(intlLocale(language)).format(pending);
  return (
    <View accessibilityLiveRegion="polite" className="flex-row items-center gap-s3 bg-warning-bg px-s4 py-s3">
      <WifiOff size={20} color={colors.status.warning} aria-hidden />
      <View className="flex-1 gap-s1">
        <Text variant="small" tone="warning">
          {pending > 0 ? t('common.offline', { count }) : t('common.offlineNoneWaiting')}
        </Text>
        {droppedAt !== null ? <LastUpdated at={droppedAt} /> : null}
      </View>
    </View>
  );
}
