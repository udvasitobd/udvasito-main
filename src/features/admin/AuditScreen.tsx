/**
 * SCR-A06 · Audit log (specs §3 SCR-A06, PRD F-804, story A03; Q-065): read-only — the caller's world, newest first,
 * 50 at a time. Filters: action, a date range (Asia/Dhaka days) and one person (tap a name, or come from SCR-A05 with
 * `?actor=`). A table on wide screens; one card per entry on a phone.
 */
import { api } from '@convex/_generated/api';
import type { Id } from '@convex/_generated/dataModel';
import { AUDIT_ACTIONS, type AuditAction } from '@convex/_lib/audit';
import { dhakaMidnight, dhakaMidnightAfter } from '@convex/rules/time';
import { usePaginatedQuery, useQuery } from 'convex/react';
import type { FunctionReturnType } from 'convex/server';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';

import { Button, Chip, DateField, Screen, Select, SkeletonCard, Text, useLanguage } from '@/components';
import { groupWords } from '@/features/alerts/words';
import { formatDhakaDateTime, todayInDhaka } from '@/lib/dates';
import { breakpoints } from '@/theme/tokens';

import { auditWords, kindKey, roleKey, statusKey } from './words';

const PAGE = 50;

type ActionChoice = AuditAction | 'all';
export type AuditRow = FunctionReturnType<typeof api.admin.audit.list>['page'][number];

export function AuditScreen() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ actor?: string }>();
  const [actorId, setActorId] = useState<Id<'profiles'> | null>((params.actor as Id<'profiles'> | undefined) ?? null);
  const [action, setAction] = useState<ActionChoice>('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const { width } = useWindowDimensions();
  const wide = width >= breakpoints.lg;

  const rangeError = fromDate !== '' && toDate !== '' && toDate < fromDate;
  const { results, status, loadMore } = usePaginatedQuery(
    api.admin.audit.list,
    rangeError
      ? 'skip'
      : {
          ...(actorId ? { actorId } : {}),
          ...(action !== 'all' ? { action } : {}),
          ...(fromDate ? { from: dhakaMidnight(fromDate) } : {}),
          ...(toDate ? { to: dhakaMidnightAfter(toDate, 1) } : {}),
        },
    { initialNumItems: PAGE },
  );
  const actor = useQuery(api.admin.people.get, actorId ? { profileId: actorId } : 'skip');

  const showActor = (id: Id<'profiles'> | null) => {
    setActorId(id);
    router.setParams({ actor: id ?? undefined });
  };
  const today = todayInDhaka();

  return (
    <Screen title={t('admin.auditTrail')} wide>
      <Text tone="muted">{t('admin.readOnlyNote')}</Text>
      <View className={wide ? 'flex-row gap-s4' : 'gap-s3'}>
        <View className={wide ? 'flex-1' : undefined}>
          <Select
            label={t('admin.auditAction')}
            value={action}
            onChange={setAction}
            options={[
              { value: 'all', label: t('admin.allActions') },
              ...AUDIT_ACTIONS.map((value) => ({ value, label: auditWords(value, t) })),
            ]}
          />
        </View>
        <View className={wide ? 'flex-1' : undefined}>
          <DateField label={t('admin.auditFromDate')} value={fromDate} onChange={setFromDate} max={today} />
        </View>
        <View className={wide ? 'flex-1' : undefined}>
          <DateField
            label={t('admin.auditToDate')}
            value={toDate}
            onChange={setToDate}
            max={today}
            {...(fromDate ? { min: fromDate } : {})}
            {...(rangeError ? { error: t('admin.auditRangeError') } : {})}
          />
        </View>
      </View>

      {actorId ? (
        <View className="flex-row flex-wrap items-center gap-s2">
          {actor ? <Chip label={t('admin.auditOnlyBy', { name: actor.name })} tone="info" /> : null}
          <Button label={t('admin.auditEveryone')} size="sm" variant="ghost" onPress={() => showActor(null)} />
        </View>
      ) : null}

      {rangeError ? null : status === 'LoadingFirstPage' ? (
        <View className="gap-s3">
          <SkeletonCard />
          <SkeletonCard />
        </View>
      ) : (
        <AuditList rows={results} wide={wide} onActor={showActor} />
      )}

      {status === 'CanLoadMore' || status === 'LoadingMore' ? (
        <Button
          label={t('admin.showMore')}
          variant="secondary"
          loading={status === 'LoadingMore'}
          onPress={() => loadMore(PAGE)}
        />
      ) : null}
    </Screen>
  );
}

/** The entries as a table (wide) or cards (phone); a name filters the log to that person's actions. */
export function AuditList({
  rows,
  wide,
  onActor,
}: {
  rows: readonly AuditRow[];
  wide: boolean;
  onActor: (profileId: Id<'profiles'>) => void;
}) {
  const { t } = useTranslation();
  if (rows.length === 0) {
    return (
      <Text tone="muted" className="py-s6 text-center">
        {t('admin.auditEmpty')}
      </Text>
    );
  }
  if (!wide) {
    return (
      <View className="gap-s3">
        {rows.map((row) => (
          <AuditCard key={row.auditId} row={row} onActor={onActor} />
        ))}
      </View>
    );
  }
  return (
    <View role="table" className="rounded-md border border-line">
      <View role="row" className="flex-row gap-s3 border-b border-line bg-surface px-s4 py-s2">
        <HeaderCell className="w-40">{t('admin.colTime')}</HeaderCell>
        <HeaderCell className="w-48">{t('admin.colActor')}</HeaderCell>
        <HeaderCell className="flex-1">{t('admin.auditAction')}</HeaderCell>
        <HeaderCell className="flex-1">{t('admin.colTarget')}</HeaderCell>
        <HeaderCell className="flex-1">{t('admin.colReason')}</HeaderCell>
      </View>
      {rows.map((row, index) => (
        <View
          key={row.auditId}
          role="row"
          className={`flex-row gap-s3 px-s4 py-s3${index < rows.length - 1 ? ' border-b border-line' : ''}`}
        >
          <View role="cell" className="w-40">
            <When at={row.at} />
          </View>
          <View role="cell" className="w-48">
            <Actor row={row} onActor={onActor} />
          </View>
          <View role="cell" className="flex-1">
            <ActionWords row={row} />
          </View>
          <View role="cell" className="flex-1">
            <Text variant="small">{targetWords(row, t)}</Text>
          </View>
          <View role="cell" className="flex-1">
            <Text variant="small">{row.reason ?? ''}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

function HeaderCell({ className, children }: { className: string; children: string }) {
  return (
    <View role="columnheader" className={className}>
      <Text variant="small" className="font-semibold">
        {children}
      </Text>
    </View>
  );
}

function AuditCard({ row, onActor }: { row: AuditRow; onActor: (profileId: Id<'profiles'>) => void }) {
  const { t } = useTranslation();
  const target = targetWords(row, t);
  return (
    <View className="gap-s1 rounded-md border border-line bg-app p-s4">
      <ActionWords row={row} />
      <Actor row={row} onActor={onActor} />
      <When at={row.at} />
      {target ? <Text variant="small">{target}</Text> : null}
      {row.reason ? <Text variant="small">{t('admin.reasonLine', { reason: row.reason })}</Text> : null}
    </View>
  );
}

function When({ at }: { at: number }) {
  const language = useLanguage();
  return (
    <Text variant="small" tone="muted">
      {formatDhakaDateTime(at, language)}
    </Text>
  );
}

function ActionWords({ row }: { row: AuditRow }) {
  const { t } = useTranslation();
  return (
    <View>
      <Text variant="bodyStrong">{auditWords(row.action, t)}</Text>
      {row.change ? (
        <Text variant="small" tone="muted">
          {t('admin.change', { from: changeWords(row, row.change.from, t), to: changeWords(row, row.change.to, t) })}
        </Text>
      ) : null}
    </View>
  );
}

/** The person who acted — a button that shows only their actions — and their role then; or "Automatic". */
function Actor({ row, onActor }: { row: AuditRow; onActor: (profileId: Id<'profiles'>) => void }) {
  const { t } = useTranslation();
  if (!row.actor) return <Text variant="small">{t('admin.automatic')}</Text>;
  const { profileId } = row.actor;
  const name = row.actor.name ?? t('admin.deletedAccount');
  return (
    <View className="items-start">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('admin.auditFilterBy', { name })}
        onPress={() => onActor(profileId)}
        className="min-h-touch justify-center"
      >
        <Text variant="small" className="font-semibold text-brand underline">
          {name}
        </Text>
      </Pressable>
      <Text variant="small" tone="muted">
        {roleWords(row.actorRole, t)}
      </Text>
    </View>
  );
}

const ROLES = ['member', 'volunteer', 'admin', 'superadmin'] as const;
const STATUSES = ['active', 'frozen', 'suspended', 'banned', 'deletion_pending', 'underage_blocked'] as const;

function roleWords(role: string, t: TFunction): string {
  return (ROLES as readonly string[]).includes(role)
    ? t(roleKey(role as (typeof ROLES)[number]))
    : t('admin.automatic');
}

/** `role_changed` keeps roles, `status_changed` statuses; an unknown code shows as it is. */
function changeWords(row: AuditRow, code: string, t: TFunction): string {
  if (row.action === 'role_changed' && (ROLES as readonly string[]).includes(code)) {
    return t(roleKey(code as (typeof ROLES)[number]));
  }
  if (row.action === 'status_changed' && (STATUSES as readonly string[]).includes(code)) {
    return t(statusKey(code as (typeof STATUSES)[number]));
  }
  return code;
}

const DRIVE_CHANGE = {
  created: 'admin.driveChange.created',
  renamed: 'admin.driveChange.renamed',
  ended: 'admin.driveChange.ended',
  reopened: 'admin.driveChange.reopened',
} as const;

function targetWords(row: AuditRow, t: TFunction): string {
  const target = row.target;
  switch (target.type) {
    case 'person':
      return target.name ?? t('admin.deletedAccount');
    case 'request':
      return target.bloodGroup
        ? t('admin.target.request', { group: groupWords(target.bloodGroup, t) })
        : t('admin.target.requestOnly');
    case 'item':
      return target.kind ? t('admin.target.item', { kind: t(kindKey(target.kind)) }) : t('admin.modItem');
    case 'setting':
      return t('admin.target.setting', { key: target.key });
    case 'drive':
      return t('admin.target.drive', { code: target.code, change: t(DRIVE_CHANGE[target.change]) });
    case 'other':
      return '';
  }
}
