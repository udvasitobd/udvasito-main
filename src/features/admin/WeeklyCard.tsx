/**
 * SCR-A01 · Weekly summary card (F-908, US-A10, Q-092; while `features.weeklySummary` is on, real admins only). The
 * last Monday–Sunday week: the AI's paragraphs in the reader's language (marked as written by AI from the numbers —
 * a suggestion to check, PRD §6) when there are any, then each number with the week before. Nothing is shown while
 * the switch is off; before the first Monday it says when the first one comes.
 */
import { api } from '@convex/_generated/api';
import { addDays } from '@convex/rules/time';
import { WEEK_NUMBER_KEYS, type WeekNumbers } from '@convex/rules/weekly';
import { useQuery } from 'convex/react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text, useLanguage } from '@/components';
import { formatCalendarDate } from '@/lib/dates';

import { Card, num } from './dashboardParts';

/** Each number's label: the dashboard's own words where it has them (Q-092). */
const LABEL: Record<keyof WeekNumbers, string> = {
  requests: 'admin.step.published',
  accepted: 'admin.step.accepted',
  donations: 'admin.step.confirmedByDonor',
  fulfilled: 'admin.weekly.fulfilled',
  firstAcceptMin: 'admin.firstAccept',
  registrations: 'admin.weekly.registrations',
  newDonors: 'admin.weekly.newDonors',
  campaignSignups: 'admin.weekly.campaignSignups',
};

export function WeeklyCard() {
  const { t } = useTranslation();
  const language = useLanguage();
  const data = useQuery(api.weekly.latest);
  if (!data) return null;
  const { summary } = data;
  if (!summary) {
    return (
      <Card title={t('admin.weekly.title')}>
        <Text tone="muted">{t('admin.weekly.none')}</Text>
      </Card>
    );
  }
  const value = (key: keyof WeekNumbers, n: number | null) =>
    n === null
      ? t('admin.noData')
      : key === 'firstAcceptMin'
        ? t('admin.minutes', { n: num(n, language) })
        : num(n, language);
  const dates = t('admin.weekly.dates', {
    from: formatCalendarDate(summary.week, language),
    to: formatCalendarDate(addDays(summary.week, 6), language),
  });
  const text = summary.text ? (language === 'bn' ? summary.text.bn : summary.text.en) : null;
  return (
    <Card title={t('admin.weekly.title')}>
      <Text tone="muted">{dates}</Text>
      {text ? (
        <View className="gap-s2 rounded-md bg-surface p-s3">
          <Text variant="small" tone="muted">
            {t('admin.weekly.aiNote')}
          </Text>
          <Text>{text}</Text>
        </View>
      ) : null}
      <View className="gap-s2">
        {WEEK_NUMBER_KEYS.map((key) => (
          <View key={key} className="flex-row flex-wrap items-baseline justify-between gap-s2">
            <Text className="min-w-0 flex-1">{t(LABEL[key])}</Text>
            <Text variant="bodyStrong">{value(key, summary.numbers[key])}</Text>
            <Text variant="small" tone="muted" className="w-full text-right">
              {t('admin.weekly.previous', { value: value(key, summary.previous[key]) })}
            </Text>
          </View>
        ))}
      </View>
    </Card>
  );
}
