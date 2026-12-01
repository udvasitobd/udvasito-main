/**
 * SCR-P01 block 4 · Live impact (F-1001, Q-079): active donors, requests helped, donations confirmed and donors by
 * blood group, from `GET /public/stats` (practice area excluded). The landing page loads this code only while
 * `features.impactNumbers` is on; the numbers are fetched after the page shows and every 5 minutes after while the
 * tab is visible — the hero never waits for them. No numbers, no block.
 */
import { BLOOD_GROUPS } from '@convex/rules/compatibility';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { groupLabel, Text, useLanguage } from '@/components';
import { cn } from '@/lib/cn';
import { CONVEX_SITE_URL } from '@/lib/convex';
import { formatDhakaDeadline, toBanglaDigits } from '@/lib/dates';
import { fetchImpact, IMPACT_REFRESH_MS, newerImpact, type ImpactNumbers as Numbers } from '@/lib/impact';
import { useNow } from '@/lib/useNow';

/** The "last update" line checks the clock this often, so an update from before midnight shows its date. */
const CLOCK_MS = 60_000;

const hidden = () => typeof document !== 'undefined' && document.visibilityState === 'hidden';

/**
 * The newest numbers; null until the first good answer. A failed refresh keeps the last ones shown. A hidden tab asks
 * nothing (each answer is a call on the free plan) and catches up when it is shown again.
 */
function useImpact(): Numbers | null {
  const [numbers, setNumbers] = useState<Numbers | null>(null);
  useEffect(() => {
    let stopped = false;
    let askedAt = 0;
    const load = async () => {
      if (hidden()) return;
      askedAt = Date.now();
      const next = await fetchImpact(CONVEX_SITE_URL);
      if (!stopped && next) setNumbers((last) => newerImpact(last, next));
    };
    const shown = () => {
      if (!hidden() && Date.now() - askedAt >= IMPACT_REFRESH_MS) void load();
    };
    void load();
    const timer = setInterval(() => void load(), IMPACT_REFRESH_MS);
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', shown);
    return () => {
      stopped = true;
      clearInterval(timer);
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', shown);
    };
  }, []);
  return numbers;
}

export function ImpactNumbers({ className, large }: { className?: string; large: boolean }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const numbers = useImpact();
  const now = useNow(CLOCK_MS);
  if (!numbers) return null;

  const digits = (n: number) => (language === 'bn' ? toBanglaDigits(String(n)) : String(n));
  // "{{count}} donors": the count picks the plural form; Bangla shows Bangla digits (specs §1.6 rule 3).
  const donorsText = (count: number) => {
    const text = t('landing.impactCount', { count });
    return language === 'bn' ? toBanglaDigits(text) : text;
  };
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
              {donorsText(numbers.donorsByGroup[group])}
            </Text>
          </View>
        ))}
      </View>
      <Text variant="small" tone="muted">
        {t('landing.impactUpdated', { time: formatDhakaDeadline(numbers.updatedAt, now, language) })}
      </Text>
    </View>
  );
}
