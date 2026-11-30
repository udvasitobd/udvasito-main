/**
 * SCR-A02 · Moderation queue (specs §3 SCR-A02, story A02; Q-064): reports and automatic flags of the caller's world —
 * waiting items first by priority then age, or the decided ones newest first — filtered by kind. Each card names the
 * kind, Report or Automatic flag, priority, the automatic pause it applied, the person and the request; it opens
 * SCR-A03. NTF-17 for a report opens this screen.
 */
import { api } from '@convex/_generated/api';
import { useQuery } from 'convex/react';
import type { FunctionArgs, FunctionReturnType } from 'convex/server';
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Chip, Screen, SegmentedTabs, Select, SkeletonCard, Text, useLanguage } from '@/components';
import { groupWords } from '@/features/alerts/words';
import { formatDhakaDateTime } from '@/lib/dates';
import { intlLocale } from '@/lib/language';

import { autoActionKey, decidedKey, kindKey, severityKey, statusKey } from './words';

type Status = 'open' | 'decided';
type Kind = FunctionArgs<typeof api.admin.moderation.list>['kind'];
type KindChoice = NonNullable<Kind> | 'all';

/** Kinds something can raise today; `signup_burst` has no job raising it yet, so it is not offered as a filter. */
const KINDS = ['money', 'fake', 'harassment', 'other', 'money_mention', 'request_farming', 'reveal_volume'] as const;

export function ModerationQueueScreen() {
  const { t } = useTranslation();
  const [status, setStatus] = useState<Status>('open');
  const [kind, setKind] = useState<KindChoice>('all');
  const items = useQuery(api.admin.moderation.list, { status, ...(kind === 'all' ? {} : { kind }) });

  return (
    <Screen title={t('admin.moderation')}>
      <SegmentedTabs
        value={status}
        onChange={setStatus}
        options={[
          { value: 'open', label: t('admin.modWaiting') },
          { value: 'decided', label: t('admin.modDecided') },
        ]}
      />
      <Select
        label={t('admin.modKind')}
        value={kind}
        onChange={setKind}
        options={[
          { value: 'all', label: t('admin.allKinds') },
          ...KINDS.map((value) => ({ value, label: t(kindKey(value)) })),
        ]}
      />
      <QueueList items={items} status={status} />
    </Screen>
  );
}

export type QueueItem = FunctionReturnType<typeof api.admin.moderation.list>[number];

export function QueueList({ items, status }: { items: readonly QueueItem[] | undefined; status: Status }) {
  const { t } = useTranslation();
  if (items === undefined) {
    return (
      <View className="gap-s3">
        <SkeletonCard />
        <SkeletonCard />
      </View>
    );
  }
  if (items.length === 0) {
    return (
      <Text tone="muted" className="py-s6 text-center">
        {t(status === 'open' ? 'admin.moderationEmpty' : 'admin.noDecided')}
      </Text>
    );
  }
  return (
    <View className="gap-s3">
      {items.map((item) => (
        <QueueCard key={item.itemId} item={item} />
      ))}
    </View>
  );
}

function QueueCard({ item }: { item: QueueItem }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const number = new Intl.NumberFormat(intlLocale(language));
  const when =
    item.status === 'decided' && item.decision !== null && item.decidedAt !== null
      ? `${t(decidedKey(item.decision))} · ${formatDhakaDateTime(item.decidedAt, language)}`
      : t('admin.addedAt', { time: formatDhakaDateTime(item.createdAt, language) });

  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push(`/admin/moderation/${item.itemId}` as Href)}
      className="gap-s2 rounded-md border border-line bg-app p-s4 active:bg-surface web:hover:bg-surface"
    >
      <Text variant="bodyStrong">{t(kindKey(item.kind))}</Text>
      <View className="flex-row flex-wrap gap-s2">
        <Chip label={t(item.type === 'report' ? 'admin.type.report' : 'admin.type.flag')} tone="info" />
        <Chip label={t(severityKey(item.severity))} tone={item.severity === 'high' ? 'brand' : 'neutral'} />
        {item.autoActions.map((action) => (
          <Chip key={action} label={t(autoActionKey(action))} tone="warning" />
        ))}
        {item.request?.hidden ? <Chip label={t('admin.hiddenChip')} tone="warning" /> : null}
      </View>
      {item.subject ? (
        <Text variant="small">
          {t('admin.about', { name: item.subject.name })}
          {item.subject.status !== 'active' ? ` · ${t(statusKey(item.subject.status))}` : ''}
        </Text>
      ) : null}
      {item.request ? (
        <Text variant="small">
          {t('admin.requestFor', {
            request: `${groupWords(item.request.bloodGroup, t)} · ${t(`requestStatus.${item.request.status}`)}`,
          })}
        </Text>
      ) : null}
      {item.reportCount > 1 ? (
        <Text variant="small">{t('admin.reportsOnItem', { n: number.format(item.reportCount) })}</Text>
      ) : null}
      <Text variant="small" tone="muted">
        {when}
      </Text>
    </Pressable>
  );
}
