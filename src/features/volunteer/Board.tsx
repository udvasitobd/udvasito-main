/**
 * SCR-V02 item 2 — the board (F-703, story V02): filters (Unclaimed / Mine / All, group, component, hospital or area
 * search) and the open requests in the volunteer's districts, live, in board order (`convex/rules/board.ts`). Each
 * item opens SCR-V03. No phone numbers here.
 */
import { api } from '@convex/_generated/api';
import { minutesWaiting, type ClaimFilter } from '@convex/rules/board';
import { REQUEST_GROUPS, type Component, type RequestGroup } from '@convex/rules/request';
import type { FunctionReturnType } from 'convex/server';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Button, Chip, Input, SegmentedTabs, Select, SkeletonCard, Text, UnitsBar, useLanguage } from '@/components';
import { BadgeCheck, ChevronRight, Clock, FileText, TriangleAlert } from '@/components/icons';
import { componentWords, groupWords } from '@/features/alerts/words';
import { VolunteerPostNote } from '@/features/requests/VolunteerPostNote';
import { toBanglaDigits } from '@/lib/dates';
import { useLiveQuery } from '@/lib/useLiveQuery';
import { useNow } from '@/lib/useNow';
import { colors } from '@/theme/tokens';

const PAGE = 20;
const MINUTE = 60 * 1000;
const SEARCH_DELAY_MS = 300;

type BoardItem = FunctionReturnType<typeof api.volunteers.board>['page'][number];

function claimChip(item: Pick<BoardItem, 'claim'>, t: ReturnType<typeof useTranslation>['t']) {
  if (item.claim.state === 'none') return { label: t('volunteer.unclaimed'), tone: 'warning' as const };
  return {
    label: t('volunteer.claimedBy', { name: item.claim.firstName ?? '' }),
    tone: item.claim.state === 'mine' ? ('success' as const) : ('info' as const),
  };
}

export function BoardCard({ item, now }: { item: BoardItem; now: number }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const digits = (value: number) => (language === 'bn' ? toBanglaDigits(String(value)) : String(value));
  const place = item.place[language] || item.area[language];
  const area = item.place[language] && item.area[language] !== place ? item.area[language] : null;
  const claim = claimChip(item, t);
  const waiting =
    item.waitingSince !== null ? t('volunteer.waiting', { min: digits(minutesWaiting(item.waitingSince, now)) }) : null;
  const searching = item.status === 'live' && item.wave > 0 && item.bloodGroup !== 'not_sure';
  const wave = searching
    ? t('request.wave', { n: digits(Math.min(item.wave, item.waveCount)), total: digits(item.waveCount) })
    : null;
  const label = [
    groupWords(item.bloodGroup, t),
    componentWords(item.component, t),
    claim.label,
    place,
    area,
    waiting,
    wave,
    item.status === 'covered' ? t('requestStatus.covered') : null,
    item.verified ? t('alert.verified') : null,
    item.slipPending ? t('admin.slips.pendingChip') : null,
    item.phoneVerified ? null : t('alert.unverified'),
    item.volunteerPosted ? t('volunteerPost.label') : null,
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => router.push({ pathname: '/volunteer/request/[id]', params: { id: item.requestId } })}
      className="gap-s3 rounded-md border border-line bg-app p-s4 active:bg-surface web:hover:bg-surface"
    >
      <View className="flex-row flex-wrap items-center gap-s2" aria-hidden>
        <Chip label={groupWords(item.bloodGroup, t)} tone="brand" />
        <Chip label={componentWords(item.component, t)} />
        <View className="flex-1" />
        <Chip label={claim.label} tone={claim.tone} />
      </View>
      <View className="flex-row items-center gap-s3" aria-hidden>
        <View className="flex-1 gap-s1">
          <Text variant="bodyStrong">{place}</Text>
          {area ? (
            <Text variant="small" tone="muted">
              {area}
            </Text>
          ) : null}
        </View>
        <ChevronRight size={20} color={colors.text.muted} />
      </View>
      <View className="flex-row flex-wrap items-center gap-s2" aria-hidden>
        {waiting ? <Chip label={waiting} tone={item.urgency === 'now' ? 'warning' : 'neutral'} icon={Clock} /> : null}
        {wave ? <Chip label={wave} /> : null}
        {item.status === 'covered' ? <Chip label={t('requestStatus.covered')} tone="success" /> : null}
        {item.verified ? <Chip label={t('alert.verified')} tone="success" icon={BadgeCheck} /> : null}
        {item.slipPending ? <Chip label={t('admin.slips.pendingChip')} tone="info" icon={FileText} /> : null}
        {item.phoneVerified ? null : <Chip label={t('alert.unverified')} tone="warning" icon={TriangleAlert} />}
      </View>
      {item.volunteerPosted ? (
        <View aria-hidden>
          <VolunteerPostNote />
        </View>
      ) : null}
      <View aria-hidden>
        <UnitsBar confirmed={item.unitsConfirmed} needed={item.unitsNeeded} compact />
      </View>
    </Pressable>
  );
}

/** The board itself: live while open; "Show more" asks for a longer page (Q-046). */
export function Board() {
  const { t } = useTranslation();
  const now = useNow(MINUTE);
  const [claim, setClaim] = useState<ClaimFilter>('all');
  const [group, setGroup] = useState<RequestGroup | 'all'>('all');
  const [component, setComponent] = useState<Component | 'all'>('all');
  const [typed, setTyped] = useState('');
  const [text, setText] = useState('');
  const [numItems, setNumItems] = useState(PAGE);

  // Wait for a pause in typing before the board searches again.
  useEffect(() => {
    const timer = setTimeout(() => setText(typed), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [typed]);

  const result = useLiveQuery(api.volunteers.board, {
    filters: { claim, group: group === 'all' ? null : group, component: component === 'all' ? null : component, text },
    paginationOpts: { numItems, cursor: null },
  });

  return (
    <View className="gap-s4">
      <Text variant="heading" accessibilityRole="header">
        {t('volunteer.board')}
      </Text>
      <SegmentedTabs
        value={claim}
        onChange={setClaim}
        options={[
          { value: 'unclaimed', label: t('volunteer.unclaimed') },
          { value: 'mine', label: t('volunteer.filterMine') },
          { value: 'all', label: t('volunteer.filterAll') },
        ]}
      />
      <View className="flex-row flex-wrap gap-s3">
        <View className="min-w-[150px] flex-1">
          <Select
            label={t('request.bloodGroup')}
            value={group}
            onChange={setGroup}
            options={[
              { value: 'all' as const, label: t('volunteer.allGroups') },
              ...REQUEST_GROUPS.map((g) => ({ value: g, label: groupWords(g, t) })),
            ]}
          />
        </View>
        <View className="min-w-[150px] flex-1">
          <Select
            label={t('request.whatNeeded')}
            value={component}
            onChange={setComponent}
            options={[
              { value: 'all' as const, label: t('volunteer.allComponents') },
              { value: 'whole_blood' as const, label: componentWords('whole_blood', t) },
              { value: 'platelets' as const, label: componentWords('platelets', t) },
            ]}
          />
        </View>
      </View>
      <Input label={t('request.searchHospital')} value={typed} onChangeText={setTyped} />

      {result === undefined ? (
        <>
          <SkeletonCard />
          <SkeletonCard />
        </>
      ) : result.page.length === 0 ? (
        <View className="rounded-md bg-surface p-s4">
          <Text tone="muted">{t('volunteer.boardEmpty')}</Text>
        </View>
      ) : (
        <View className="gap-s3">
          {result.page.map((item) => (
            <BoardCard key={item.requestId} item={item} now={now} />
          ))}
          {result.isDone ? null : (
            <Button label={t('volunteer.showMore')} variant="secondary" onPress={() => setNumItems((n) => n + PAGE)} />
          )}
        </View>
      )}
    </View>
  );
}
