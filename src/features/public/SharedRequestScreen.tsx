/**
 * SCR-P02 · Shared request · `/r/[slug]` (specs §3, Q-076) — the anonymised request: group, component, bags, the
 * hospital (or only the thana), needed-by and status. **No names, no numbers.** The language comes from `?lang`
 * (applied at start-up, `src/lib/language.ts`). A merged request shows the one it joined (the server follows it).
 * With only `features.duplicateWarning` on, this is the card and status only; "I can help", the report link and the
 * share preview come with `features.sharedLinks`.
 */
import { api } from '@convex/_generated/api';
import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Banner, Chip, Screen, SkeletonCard, Text, UnitsBar, useLanguage } from '@/components';
import { Droplet } from '@/components/icons';
import { componentWords, deadlineWords, groupWords } from '@/features/alerts/words';
import { statusChip } from '@/features/requests/status';
import { useLiveQuery } from '@/lib/useLiveQuery';
import { useNow } from '@/lib/useNow';

const MINUTE_MS = 60 * 1000;

export function SharedRequestScreen() {
  const { t } = useTranslation();
  const language = useLanguage();
  const now = useNow(MINUTE_MS);
  const params = useLocalSearchParams<{ slug: string }>();
  const view = useLiveQuery(api.requests.publicView, { slug: String(params.slug ?? '') });

  if (view === undefined) {
    return (
      <Screen title={t('publicRequest.title')} backHref="/">
        <SkeletonCard />
      </Screen>
    );
  }

  const closed = view.status === 'closed';
  const status = statusChip(view, t);
  const area = view.areaName[language] || view.areaName.en;
  const hospital = view.hospitalName ? view.hospitalName[language] || view.hospitalName.en : '';
  const place = hospital || area;
  return (
    <Screen title={t('publicRequest.title')} backHref="/" practice={view.practice}>
      <View className="gap-s6">
        <View className="gap-s3">
          <View className="flex-row flex-wrap items-center gap-s2">
            <Chip label={groupWords(view.bloodGroup, t)} tone="brand" />
            <Chip label={componentWords(view.component, t)} />
            {view.isDengue ? <Chip label={t('request.dengue')} tone="warning" icon={Droplet} /> : null}
            <Chip label={status.label} tone={status.tone} />
          </View>
          <View className="gap-s1">
            <Text variant="heading" accessibilityRole="header">
              {place}
            </Text>
            {hospital && area && area !== place ? <Text tone="muted">{area}</Text> : null}
            {closed ? null : <Text variant="bodyStrong">{deadlineWords(view.neededBy, now, language, t)}</Text>}
          </View>
          <UnitsBar confirmed={view.unitsConfirmed} needed={view.unitsNeeded} />
        </View>
        {closed ? <Banner kind="info" text={t('publicRequest.closed')} /> : null}
      </View>
    </Screen>
  );
}
