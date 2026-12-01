/**
 * SCR-V04 · Slip checks · `/volunteer/slips` (F-209, US-V05, Q-081). Approved volunteers and admins (G7), only while
 * `features.slips` is on — otherwise "not found" here. The requests on the volunteer's board (admins: all) whose
 * hospital slip waits for a check, oldest first, live: group, component, bags, hospital or area, when it was needed
 * by and when the photo came. A row opens the check below it (`SlipReview`), one at a time. No phone numbers here.
 */
import { api } from '@convex/_generated/api';
import type { Id } from '@convex/_generated/dataModel';
import { useQuery } from 'convex/react';
import type { FunctionReturnType } from 'convex/server';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Chip, ErrorState, Screen, SkeletonCard, Text, useLanguage } from '@/components';
import { ChevronDown, ChevronRight, Clock } from '@/components/icons';
import { componentWords, deadlineWords, groupWords, timeAgoWords, unitsWords } from '@/features/alerts/words';
import { LoadingScreen } from '@/features/account/Gate';
import { SlipReview } from '@/features/navigation/lazyScreens';
import { useAppConfig } from '@/lib/appConfig';
import { useNow } from '@/lib/useNow';
import { colors } from '@/theme/tokens';

type Waiting = FunctionReturnType<typeof api.slips.queue>[number];

const MINUTE = 60 * 1000;

export function SlipChecksScreen() {
  const { t } = useTranslation();
  const config = useAppConfig();
  const queue = useQuery(api.slips.queue, config?.features.slips ? {} : 'skip');
  const [open, setOpen] = useState<Id<'requests'> | null>(null);
  if (config === undefined) return <LoadingScreen />;
  if (!config.features.slips) {
    return (
      <Screen title={t('slips.title')}>
        <ErrorState code="ERR_NOT_FOUND" />
      </Screen>
    );
  }

  let content;
  if (queue === undefined) {
    content = (
      <>
        <SkeletonCard />
        <SkeletonCard />
      </>
    );
  } else if (queue.length === 0) {
    content = (
      <View className="rounded-md border border-line bg-surface p-s4">
        <Text>{t('slips.empty')}</Text>
      </View>
    );
  } else {
    content = queue.map((item) => (
      <SlipRow
        key={item.requestId}
        item={item}
        open={open === item.requestId}
        onToggle={() => setOpen(open === item.requestId ? null : item.requestId)}
        onDone={() => setOpen(null)}
      />
    ));
  }
  return <Screen title={t('slips.title')}>{content}</Screen>;
}

function SlipRow({
  item,
  open,
  onToggle,
  onDone,
}: {
  item: Waiting;
  open: boolean;
  onToggle: () => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const language = useLanguage();
  const now = useNow(MINUTE);
  const place = item.place[language] || item.area[language];
  const area = item.place[language] && item.area[language] !== place ? item.area[language] : null;
  const sent = timeAgoWords(item.sentAt, now, language, t);
  const needed = deadlineWords(item.neededBy, now, language, t);
  const Chevron = open ? ChevronDown : ChevronRight;
  const label = [
    groupWords(item.bloodGroup, t),
    componentWords(item.component, t),
    unitsWords(item.unitsNeeded, language, t),
    place,
    area,
    needed,
    sent,
  ]
    .filter(Boolean)
    .join(', ');
  return (
    <View className="gap-s4 rounded-md border border-line bg-app p-s4">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        aria-expanded={open}
        onPress={onToggle}
        className="min-h-touch gap-s3 active:opacity-80"
      >
        <View className="flex-row flex-wrap items-center gap-s2" aria-hidden>
          <Chip label={groupWords(item.bloodGroup, t)} tone="brand" />
          <Chip label={componentWords(item.component, t)} />
          <Text variant="small">{unitsWords(item.unitsNeeded, language, t)}</Text>
          <View className="flex-1" />
          <Chevron size={20} color={colors.text.muted} />
        </View>
        <View className="gap-s1" aria-hidden>
          <Text variant="bodyStrong">{place}</Text>
          {area ? (
            <Text variant="small" tone="muted">
              {area}
            </Text>
          ) : null}
          <Text variant="small" tone="muted">
            {needed}
          </Text>
        </View>
        <View className="flex-row" aria-hidden>
          <Chip label={sent} icon={Clock} />
        </View>
      </Pressable>
      {open ? <SlipReview requestId={item.requestId} onDone={onDone} /> : null}
    </View>
  );
}
