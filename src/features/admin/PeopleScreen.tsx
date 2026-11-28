/**
 * SCR-A04 · People (specs §3 SCR-A04, story A05): **Volunteer applications** (oldest first: name, phone verified,
 * areas, institution, motivation; Approve / Reject with a reason) and **Search people** by name or internal ID —
 * never by phone. Shown by the Admin tab until the dashboard exists (Q-040) and at `/admin/people` (NTF-17, Q-041).
 */
import { api } from '@convex/_generated/api';
import type { Id } from '@convex/_generated/dataModel';
import { useMutation, useQuery } from 'convex/react';
import type { FunctionReturnType } from 'convex/server';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Button, Chip, Input, Screen, SegmentedTabs, SkeletonCard, Text, useLanguage, useToast } from '@/components';
import { BadgeCheck, CircleAlert } from '@/components/icons';
import { formatDhakaDate } from '@/lib/dates';
import { errorMessage } from '@/lib/errors';

import { ReasonSheet } from './ReasonSheet';
import { areaLabel, donorGroupWords, roleKey, statusKey } from './words';

type Tab = 'applications' | 'search';

export function PeopleScreen({ root = false }: { root?: boolean }) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>('applications');
  return (
    <Screen root={root} title={t('admin.people')}>
      <SegmentedTabs
        value={tab}
        onChange={setTab}
        options={[
          { value: 'applications', label: t('admin.applications') },
          { value: 'search', label: t('admin.searchPeople') },
        ]}
      />
      {tab === 'applications' ? <Applications /> : <Search />}
    </Screen>
  );
}

// ── Volunteer applications ──────────────────────────────────────────────────

export type Application = FunctionReturnType<typeof api.admin.people.applications>[number];

function Applications() {
  const { t } = useTranslation();
  const list = useQuery(api.admin.people.applications);
  if (list === undefined) return <SkeletonCard />;
  if (list.length === 0) {
    return (
      <Text tone="muted" className="py-s4 text-center">
        {t('admin.noApplications')}
      </Text>
    );
  }
  return (
    <View className="gap-s3">
      {list.map((item) => (
        <ApplicationCard key={item.volunteerProfileId} item={item} />
      ))}
    </View>
  );
}

export function ApplicationCard({ item }: { item: Application }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const toast = useToast();
  const review = useMutation(api.admin.people.reviewVolunteer);
  const [rejecting, setRejecting] = useState(false);
  const [busy, setBusy] = useState(false);

  const approve = async () => {
    setBusy(true);
    try {
      await review({ volunteerProfileId: item.volunteerProfileId, decision: 'approve' });
      toast.show(t('admin.done'));
    } catch (error) {
      const message = errorMessage(error);
      toast.show(t(message.key, message.params ?? {}));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View className="gap-s3 rounded-md border border-line bg-app p-s4">
      <View className="flex-row flex-wrap items-center gap-s2">
        <Text variant="bodyStrong" className="flex-1">
          {item.name}
        </Text>
        <Chip
          label={t(item.phoneVerified ? 'admin.phoneVerified' : 'admin.phoneNotVerified')}
          tone={item.phoneVerified ? 'success' : 'warning'}
          icon={item.phoneVerified ? BadgeCheck : CircleAlert}
        />
      </View>
      <View className="gap-s1">
        <Text variant="small" tone="muted">
          {t('admin.areas')}
        </Text>
        <View className="flex-row flex-wrap gap-s2">
          {item.areas.map((area) => (
            <Chip key={area._id} label={areaLabel(area, language, t)} />
          ))}
        </View>
      </View>
      {item.institution ? <Text variant="small">{item.institution}</Text> : null}
      <Text>{item.motivation}</Text>
      <View className="flex-row flex-wrap gap-s2">
        <Button label={t('admin.approve')} size="sm" loading={busy} onPress={() => void approve()} />
        <Button label={t('admin.reject')} size="sm" variant="danger" onPress={() => setRejecting(true)} />
        <Button
          label={t('admin.viewPerson')}
          size="sm"
          variant="ghost"
          onPress={() => router.push({ pathname: '/admin/people/[id]', params: { id: item.profileId } })}
        />
      </View>
      <ReasonSheet
        open={rejecting}
        title={t('admin.reject')}
        confirmLabel={t('admin.reject')}
        danger
        onClose={() => setRejecting(false)}
        onConfirm={async (reason) => {
          await review({ volunteerProfileId: item.volunteerProfileId, decision: 'reject', reason });
          setRejecting(false);
          toast.show(t('admin.done'));
        }}
      />
    </View>
  );
}

// ── Search people ───────────────────────────────────────────────────────────

function Search() {
  const { t } = useTranslation();
  const language = useLanguage();
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setQuery(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);
  const results = useQuery(api.admin.people.search, query ? { text: query } : 'skip');

  return (
    <View className="gap-s3">
      <Input
        label={t('admin.searchLabel')}
        value={text}
        onChangeText={setText}
        autoCapitalize="words"
        autoCorrect={false}
        returnKeyType="search"
      />
      {query === '' ? null : results === undefined ? (
        <SkeletonCard />
      ) : results.length === 0 ? (
        <Text tone="muted">{t('common.noMatches')}</Text>
      ) : (
        results.map((person) => (
          <Pressable
            key={person.profileId}
            accessibilityRole="button"
            onPress={() =>
              router.push({ pathname: '/admin/people/[id]', params: { id: person.profileId as Id<'profiles'> } })
            }
            className="gap-s2 rounded-md border border-line bg-app p-s4 active:bg-surface web:hover:bg-surface"
          >
            <Text variant="bodyStrong">{person.name}</Text>
            <View className="flex-row flex-wrap gap-s2">
              <Chip label={t(roleKey(person.role))} tone="info" />
              <Chip label={t(statusKey(person.status))} tone={person.status === 'active' ? 'success' : 'warning'} />
              {person.bloodGroup ? <Chip label={donorGroupWords(person.bloodGroup, t)} tone="brand" /> : null}
            </View>
            <Text variant="small" tone="muted">
              {t('admin.joined', { date: formatDhakaDate(person.joinedAt, language) })}
            </Text>
          </Pressable>
        ))
      )}
    </View>
  );
}
