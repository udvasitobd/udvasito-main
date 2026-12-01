/**
 * SCR-P01 block 4 · Live impact (F-1001, Q-079): active donors, requests helped, donations confirmed and donors by
 * blood group, from `GET /public/stats` (practice area excluded). The landing page loads this code only while
 * `features.impactNumbers` is on; the numbers are fetched after the page shows and every 5 minutes after — the hero
 * never waits for them. No numbers, no block.
 */
import { BLOOD_GROUPS } from '@convex/rules/compatibility';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { groupLabel, Text, useLanguage } from '@/components';
import { cn } from '@/lib/cn';
import { CONVEX_SITE_URL } from '@/lib/convex';
import { formatDhakaDeadline, toBanglaDigits } from '@/lib/dates';
import { fetchImpact, IMPACT_REFRESH_MS, type ImpactNumbers as Numbers } from '@/lib/impact';

type Loaded = { numbers: Numbers; at: number };

/** The numbers and when they arrived; null until the first good answer. A failed refresh keeps the last ones shown. */
function useImpact(): Loaded | null {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  useEffect(() => {
    let stopped = false;
    const load = async () => {
      const next = await fetchImpact(CONVEX_SITE_URL);
      if (!stopped && next) setLoaded({ numbers: next, at: Date.now() });
    };
    void load();
    const timer = setInterval(() => void load(), IMPACT_REFRESH_MS);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, []);
  return loaded;
}

export function ImpactNumbers({ className, large }: { className?: string; large: boolean }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const loaded = useImpact();
  if (!loaded) return null;
  const { numbers, at } = loaded;

  const digits = (n: number) => (language === 'bn' ? toBanglaDigits(String(n)) : String(n));
  const totals = [
    { key: 'landing.impactDonors', n: numbers.donorsLive },
    { key: 'landing.impactHelped', n: numbers.requestsHelped },
    { key: 'landing.impactDonations', n: numbers.donationsConfirmed },
  ] as const;

  return (
    <View className={cn('gap-s4', className)}>
      <Text variant="title" aria-level={2} className={large ? 'text-center' : undefined}>
        {t('landing.impactTitle')}
      </Text>
      <View role="list" className="flex-row flex-wrap gap-s4">
        {totals.map((total) => (
          <View
            key={total.key}
            role="listitem"
            className="gap-s1 rounded-md border border-line bg-app p-s4"
            style={{ flexBasis: large ? '28%' : '100%', flexGrow: 1 }}
          >
            <Text variant="display" tone="brand" role="none">
              {digits(total.n)}
            </Text>
            <Text variant="bodyStrong">{t(total.key)}</Text>
          </View>
        ))}
      </View>
      <Text variant="heading" aria-level={3}>
        {t('landing.impactByGroup')}
      </Text>
      <View role="list" className="flex-row flex-wrap gap-s2">
        {BLOOD_GROUPS.map((group) => (
          <View
            key={group}
            role="listitem"
            className="items-center gap-s1 rounded-md bg-surface p-s3"
            style={{ flexBasis: '22%', flexGrow: 1 }}
          >
            <Text variant="heading" tone="brand" role="none">
              {groupLabel(group)}
            </Text>
            <Text variant="small" className="text-center">
              {t('landing.impactCount', { n: digits(numbers.donorsByGroup[group]) })}
            </Text>
          </View>
        ))}
      </View>
      <Text variant="small" tone="muted">
        {t('landing.impactUpdated', { time: formatDhakaDeadline(numbers.updatedAt, at, language) })}
      </Text>
    </View>
  );
}
