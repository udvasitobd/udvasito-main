/**
 * Pieces the dashboard (SCR-A01) shares with the practice-area screen (SCR-A09, its practice funnel). They live
 * here, not in DashboardScreen.tsx, so the two screens' web chunks share only this small module: anything both
 * import goes into the start-up `__common` chunk (specs §7.1 budget).
 */
import type { api } from '@convex/_generated/api';
import type { FunctionReturnType } from 'convex/server';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text, useLanguage } from '@/components';
import { toBanglaDigits } from '@/lib/dates';
import type { Language } from '@/lib/language';

type FunnelData = NonNullable<FunctionReturnType<typeof api.admin.dashboard.get>>['stats']['funnel'];

export const num = (n: number, language: Language) => (language === 'bn' ? toBanglaDigits(String(n)) : String(n));

export function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View className="gap-s3 rounded-md border border-line bg-app p-s4">
      <Text variant="heading">{title}</Text>
      {children}
    </View>
  );
}

// ── Funnel ──────────────────────────────────────────────────────────────────

const STEPS = [
  'published',
  'notified',
  'opened',
  'accepted',
  'contactShared',
  'reportedByRequester',
  'confirmedByDonor',
] as const;

/** The request-to-donation funnel; also the practice funnel on SCR-A09, which is kept apart from the real one. */
export function Funnel({ funnel, title, note }: { funnel: FunnelData; title: string; note: string }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const { steps, responseRatePct } = funnel;
  const top = steps.published;
  return (
    <Card title={title}>
      <Text variant="small" tone="muted">
        {note}
      </Text>
      <View className="gap-s2">
        {STEPS.map((step) => {
          const n = steps[step];
          const label = t(`admin.step.${step}`);
          return (
            <View key={step} accessible accessibilityLabel={`${label}: ${num(n, language)}`} className="gap-s1">
              <View className="flex-row gap-s2">
                <Text variant="small" className="flex-1">
                  {label}
                </Text>
                <Text variant="small" className="font-semibold">
                  {num(n, language)}
                </Text>
              </View>
              <View className="h-2 w-full overflow-hidden rounded-pill bg-surface">
                <View
                  className="h-full rounded-pill bg-brand-navy"
                  style={{ width: `${top > 0 ? Math.round((n / top) * 100) : 0}%` }}
                />
              </View>
            </View>
          );
        })}
      </View>
      {responseRatePct !== null ? (
        <Text variant="bodyStrong">{t('admin.responseRate', { pct: num(responseRatePct, language) })}</Text>
      ) : null}
    </Card>
  );
}
