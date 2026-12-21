/**
 * SCR-D06 · Donation history · `/donor/history` (F-506, US-D12, Q-083). The donor's own confirmed donations, newest
 * first — the day, the hospital (or the place as donors saw it), the group and the component — with the total, the
 * milestone badges (1, 5, 10, 25: earned, or how many are still to go — in words beside an icon, never colour alone)
 * and the next eligible date. Only while `features.donorHistory` is on; before donor setup, or while it is off, "not
 * found". No phone number, patient or ward here.
 */
import { api } from '@convex/_generated/api';
import { useQuery } from 'convex/react';
import type { FunctionReturnType } from 'convex/server';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Chip, ErrorState, Screen, SkeletonCard, Text, useLanguage } from '@/components';
import { BadgeCheck, Clock } from '@/components/icons';
import { LoadingScreen } from '@/features/account/Gate';
import { componentWords, groupWords } from '@/features/alerts/words';
import { EligibilityLine } from '@/features/donor/DonorStatus';
import { useAppConfig } from '@/lib/appConfig';
import { formatCalendarDate, toBanglaDigits } from '@/lib/dates';
import type { Language } from '@/lib/language';
import { colors } from '@/theme/tokens';

type History = NonNullable<FunctionReturnType<typeof api.donors.history>>;
type Donation = History['donations'][number];
type Milestone = History['milestones'][number];

const inDigits = (text: string, language: Language) => (language === 'bn' ? toBanglaDigits(text) : text);

export function DonorHistoryScreen() {
  const { t } = useTranslation();
  const language = useLanguage();
  const config = useAppConfig();
  const on = config?.features.donorHistory === true;
  const history = useQuery(api.donors.history, on ? {} : 'skip');
  if (config === undefined) return <LoadingScreen />;
  if (!on || history === null) {
    return (
      <Screen title={t('donorHistory.title')}>
        <ErrorState code="ERR_NOT_FOUND" />
      </Screen>
    );
  }
  if (history === undefined) {
    return (
      <Screen title={t('donorHistory.title')}>
        <SkeletonCard />
        <SkeletonCard />
      </Screen>
    );
  }

  return (
    <Screen title={t('donorHistory.title')}>
      <View className="gap-s2 rounded-md border border-line bg-app p-s4">
        {history.total > 0 ? (
          <Text variant="bodyStrong">{inDigits(t('donorHistory.total', { count: history.total }), language)}</Text>
        ) : null}
        <EligibilityLine eligibleFrom={history.eligibleFrom} />
      </View>

      <View className="gap-s3">
        <Text variant="heading" accessibilityRole="header">
          {t('donorHistory.badges')}
        </Text>
        <View className="gap-s2">
          {history.milestones.map((milestone) => (
            <MilestoneRow key={milestone.count} milestone={milestone} />
          ))}
        </View>
      </View>

      {history.donations.length === 0 ? (
        <View className="rounded-md border border-line bg-surface p-s4">
          <Text>{t('donorHistory.empty')}</Text>
        </View>
      ) : (
        <View className="gap-s3">
          {history.donations.map((donation) => (
            <DonationRow key={donation.responseId} donation={donation} />
          ))}
        </View>
      )}
    </Screen>
  );
}

function MilestoneRow({ milestone }: { milestone: Milestone }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const name = inDigits(t('donorHistory.badge', { count: milestone.count }), language);
  const status = milestone.earned
    ? t('donorHistory.earned')
    : inDigits(t('donorHistory.toGo', { count: milestone.left }), language);
  const Icon = milestone.earned ? BadgeCheck : Clock;
  return (
    <View
      accessible
      accessibilityLabel={`${name}, ${status}`}
      className="min-h-touch flex-row items-center gap-s3 rounded-md border border-line bg-app px-s4 py-s2"
    >
      <Icon
        size={24}
        color={milestone.earned ? colors.status.successText : colors.text.muted}
        strokeWidth={milestone.earned ? 2.5 : 2}
        aria-hidden
      />
      <View className="flex-1" aria-hidden>
        <Text variant="bodyStrong">{name}</Text>
      </View>
      <View aria-hidden>
        <Text variant="small" tone={milestone.earned ? 'success' : 'muted'}>
          {status}
        </Text>
      </View>
    </View>
  );
}

function DonationRow({ donation }: { donation: Donation }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const date = formatCalendarDate(donation.date, language);
  const place = donation.place[language];
  const group = donation.group === null ? null : groupWords(donation.group, t);
  const component = componentWords(donation.component, t);
  const label = [date, place, group, component].filter(Boolean).join(', ');
  return (
    <View accessible accessibilityLabel={label} className="gap-s2 rounded-md border border-line bg-app p-s4">
      <Text variant="bodyStrong">{date}</Text>
      {place ? <Text>{place}</Text> : null}
      <View className="flex-row flex-wrap items-center gap-s2">
        {group ? <Chip label={group} tone="brand" /> : null}
        <Chip label={component} />
      </View>
    </View>
  );
}
