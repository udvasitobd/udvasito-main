/**
 * SCR-A03 · Moderation item (specs §3 SCR-A03, story A02; Q-064): the reports (reason, details, who sent them), what
 * an automatic flag found, the request, the person's history and the audit log around them. The decision panel shows
 * only what the server allows (`can`): Dismiss · Warn user · Hide request · Suspend · Ban · Restore, each with a
 * reason; "Lift the automatic pause" where this item's report paused something. Two columns from 1024 px.
 */
import { api } from '@convex/_generated/api';
import type { Id } from '@convex/_generated/dataModel';
import type { Decision } from '@convex/rules/moderation';
import { SUSPEND_DAYS } from '@convex/rules/people';
import { useMutation, useQuery } from 'convex/react';
import type { FunctionReturnType } from 'convex/server';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import {
  Banner,
  Button,
  Chip,
  ChoiceGroup,
  Screen,
  SkeletonCard,
  SwitchRow,
  Text,
  useLanguage,
  useToast,
} from '@/components';
import { BadgeCheck, CircleAlert } from '@/components/icons';
import { componentWords, groupWords, unitsWords } from '@/features/alerts/words';
import { formatDhakaDate, formatDhakaDateTime } from '@/lib/dates';
import { intlLocale } from '@/lib/language';
import { breakpoints } from '@/theme/tokens';

import { ReasonSheet } from './ReasonSheet';
import {
  auditWords,
  autoActionKey,
  decidedKey,
  decideKey,
  flagWhyKey,
  isFlagKind,
  kindKey,
  roleKey,
  severityKey,
  statusKey,
} from './words';

export function ModerationItemScreen({ itemId }: { itemId: Id<'moderationItems'> }) {
  const { t } = useTranslation();
  const item = useQuery(api.admin.moderation.get, { itemId });
  if (item === undefined) {
    return (
      <Screen title={t('admin.modItem')}>
        <SkeletonCard />
        <SkeletonCard />
      </Screen>
    );
  }
  return (
    <Screen title={t('admin.modItem')} wide>
      <ItemView item={item} />
    </Screen>
  );
}

export type ModerationItem = FunctionReturnType<typeof api.admin.moderation.get>;

export function ItemView({ item }: { item: ModerationItem }) {
  const { width } = useWindowDimensions();
  const twoColumns = width >= breakpoints.lg;
  const facts = (
    <>
      <Header item={item} />
      {item.type === 'flag' && isFlagKind(item.kind) ? <FlagNote kind={item.kind} /> : null}
      {item.reports.length > 0 ? <Reports item={item} /> : null}
      {item.request ? <RequestCard request={item.request} /> : null}
      {item.subject ? <PersonCard person={item.subject} /> : null}
    </>
  );
  const side = (
    <>
      <DecisionPanel item={item} />
      <Trail trail={item.trail} />
    </>
  );
  if (!twoColumns) {
    return (
      <View className="gap-s4">
        {facts}
        {side}
      </View>
    );
  }
  return (
    <View className="flex-row items-start gap-s4">
      <View className="flex-1 gap-s4">{facts}</View>
      <View className="flex-1 gap-s4">{side}</View>
    </View>
  );
}

function Card({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <View className="gap-s3 rounded-md border border-line bg-app p-s4">
      {title ? (
        <Text variant="heading" accessibilityRole="header">
          {title}
        </Text>
      ) : null}
      {children}
    </View>
  );
}

function Header({ item }: { item: ModerationItem }) {
  const { t } = useTranslation();
  const language = useLanguage();
  return (
    <View className="gap-s2">
      <Text variant="title" accessibilityRole="header">
        {t(kindKey(item.kind))}
      </Text>
      <View className="flex-row flex-wrap gap-s2">
        <Chip label={t(item.type === 'report' ? 'admin.type.report' : 'admin.type.flag')} tone="info" />
        <Chip label={t(severityKey(item.severity))} tone={item.severity === 'high' ? 'brand' : 'neutral'} />
        <Chip
          label={t(item.status === 'open' ? 'admin.modWaiting' : 'admin.modDecided')}
          tone={item.status === 'open' ? 'warning' : 'success'}
        />
        {item.autoActions.map((action) => (
          <Chip key={action} label={t(autoActionKey(action))} tone="warning" />
        ))}
      </View>
      <Text variant="small" tone="muted">
        {t('admin.addedAt', { time: formatDhakaDateTime(item.createdAt, language) })}
      </Text>
    </View>
  );
}

function FlagNote({ kind }: { kind: Parameters<typeof flagWhyKey>[0] }) {
  const { t } = useTranslation();
  return (
    <Card>
      <Text>{t(flagWhyKey(kind))}</Text>
      <Text variant="small" tone="muted">
        {t('admin.flagNote')}
      </Text>
    </Card>
  );
}

function Reports({ item }: { item: ModerationItem }) {
  const { t } = useTranslation();
  const language = useLanguage();
  return (
    <Card title={t('admin.modReports')}>
      {item.reports.map((report, index) => (
        <View key={report.reportId} className={index === 0 ? 'gap-s1' : 'gap-s1 border-t border-line pt-s3'}>
          <Text variant="bodyStrong">{t(kindKey(report.reason))}</Text>
          <Text variant="small" tone="muted">
            {t('admin.reportFrom', {
              name: report.reporterName ?? '—',
              time: formatDhakaDateTime(report.at, language),
            })}
          </Text>
          {report.details ? <Text>{`“${report.details}”`}</Text> : null}
          {report.autoAction ? (
            <View className="flex-row">
              <Chip label={t(autoActionKey(report.autoAction))} tone="warning" />
            </View>
          ) : null}
          {report.reporterName !== null ? (
            <View className="flex-row">
              <Button
                label={t('admin.viewPerson')}
                size="sm"
                variant="ghost"
                onPress={() => router.push({ pathname: '/admin/people/[id]', params: { id: report.reporterId } })}
              />
            </View>
          ) : null}
        </View>
      ))}
    </Card>
  );
}

function RequestCard({ request }: { request: NonNullable<ModerationItem['request']> }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const place = request.place[language] || request.area[language];
  const area = request.area[language];
  return (
    <Card title={t('admin.modRequest')}>
      <Text variant="bodyStrong">
        {`${groupWords(request.bloodGroup, t)} · ${componentWords(request.component, t)} · ${unitsWords(request.unitsNeeded, language, t)}`}
      </Text>
      <Text>{place && area && place !== area ? `${place} · ${area}` : place}</Text>
      <View className="flex-row flex-wrap gap-s2">
        <Chip label={t(`requestStatus.${request.status}`)} tone={request.status === 'closed' ? 'neutral' : 'info'} />
        {request.hidden ? <Chip label={t('admin.hiddenChip')} tone="warning" /> : null}
        {request.revealsFrozen ? <Chip label={t('admin.auto.reveals_frozen')} tone="warning" /> : null}
      </View>
      <Text variant="small" tone="muted">
        {t('admin.neededBy', { time: formatDhakaDateTime(request.neededBy, language) })}
      </Text>
      <Text variant="small" tone="muted">
        {t('admin.postedAt', { time: formatDhakaDateTime(request.createdAt, language) })}
      </Text>
    </Card>
  );
}

function PersonCard({ person }: { person: NonNullable<ModerationItem['subject']> }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const number = new Intl.NumberFormat(intlLocale(language));
  return (
    <Card title={t('admin.modPerson')}>
      <Text variant="bodyStrong">{person.name}</Text>
      <View className="flex-row flex-wrap gap-s2">
        <Chip label={t(roleKey(person.role))} tone="info" />
        <Chip label={t(statusKey(person.status))} tone={person.status === 'active' ? 'success' : 'warning'} />
        <Chip
          label={t(person.phoneVerified ? 'admin.phoneVerified' : 'admin.phoneNotVerified')}
          tone={person.phoneVerified ? 'success' : 'warning'}
          icon={person.phoneVerified ? BadgeCheck : CircleAlert}
        />
      </View>
      <View className="gap-s1">
        <Text variant="small">{t('admin.requestsCount', { n: number.format(person.counts.requests) })}</Text>
        <Text variant="small">{t('admin.reportsCount', { n: number.format(person.counts.reports) })}</Text>
        <Text variant="small">{t('admin.revealsCount', { n: number.format(person.counts.reveals) })}</Text>
        <Text variant="small">{t('admin.otherOpen', { n: number.format(person.counts.otherOpen) })}</Text>
        <Text variant="small" tone="muted">
          {t('admin.joined', { date: formatDhakaDate(person.joinedAt, language) })}
        </Text>
      </View>
      <View className="flex-row">
        <Button
          label={t('admin.viewPerson')}
          size="sm"
          variant="secondary"
          onPress={() => router.push({ pathname: '/admin/people/[id]', params: { id: person.profileId } })}
        />
      </View>
    </Card>
  );
}

const DANGER: readonly Decision[] = ['hide_request', 'suspend', 'ban'];

function DecisionPanel({ item }: { item: ModerationItem }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const toast = useToast();
  const number = new Intl.NumberFormat(intlLocale(language));
  const decide = useMutation(api.admin.moderation.decide);
  const [open, setOpen] = useState<Decision | null>(null);
  const [days, setDays] = useState<string | null>(null);
  const [lift, setLift] = useState(true);

  if (item.decided) {
    const { decided } = item;
    return (
      <Card title={t('admin.decision')}>
        {decided.decision !== null ? <Text variant="bodyStrong">{t(decidedKey(decided.decision))}</Text> : null}
        {decided.at !== null ? (
          <Text variant="small" tone="muted">
            {t('admin.decidedBy', { name: decided.byName ?? '—', time: formatDhakaDateTime(decided.at, language) })}
          </Text>
        ) : null}
        {decided.reason ? <Text>{t('admin.reasonLine', { reason: decided.reason })}</Text> : null}
      </Card>
    );
  }
  if (item.can.ownItem) {
    return (
      <Card title={t('admin.decision')}>
        <Banner kind="info" text={t('admin.ownItem')} />
      </Card>
    );
  }

  const offersLift = open !== null && item.can.lift.includes(open);
  const notifies = open !== null && (item.can.notifies.includes(open) || (offersLift && lift));
  const name = item.subject?.name ?? '';
  const note =
    open === null
      ? undefined
      : [
          open === 'hide_request' ? t('admin.hideNote') : null,
          notifies && name ? t('admin.notifiesNote', { name }) : t('admin.noMessageNote'),
        ]
          .filter(Boolean)
          .join(' ');

  return (
    <Card title={t('admin.decision')}>
      <View className="flex-row flex-wrap gap-s2">
        {item.can.decisions.map((decision) => (
          <Button
            key={decision}
            label={t(decideKey(decision))}
            size="sm"
            variant={DANGER.includes(decision) ? 'danger' : 'secondary'}
            onPress={() => {
              setDays(null);
              setLift(true);
              setOpen(decision);
            }}
          />
        ))}
      </View>
      <ReasonSheet
        open={open !== null}
        title={open ? t(decideKey(open)) : ''}
        confirmLabel={open ? t(decideKey(open)) : ''}
        danger={open !== null && DANGER.includes(open)}
        ready={open !== 'suspend' || days !== null}
        note={note}
        onClose={() => setOpen(null)}
        onConfirm={async (reason) => {
          if (open === null) return;
          await decide({
            itemId: item.itemId,
            decision: open,
            reason,
            ...(open === 'suspend' && days !== null ? { suspendDays: Number(days) } : {}),
            ...(offersLift ? { lift } : {}),
          });
          setOpen(null);
          toast.show(t('admin.done'));
        }}
      >
        {open === 'suspend' ? (
          <ChoiceGroup
            label={t('admin.suspendFor')}
            value={days}
            options={SUSPEND_DAYS.map((n) => ({ value: String(n), label: t('admin.days', { n: number.format(n) }) }))}
            onChange={setDays}
          />
        ) : null}
        {offersLift ? (
          <SwitchRow label={t('admin.liftPause')} helper={t('admin.liftPauseHelp')} value={lift} onChange={setLift} />
        ) : null}
      </ReasonSheet>
    </Card>
  );
}

function Trail({ trail }: { trail: ModerationItem['trail'] }) {
  const { t } = useTranslation();
  const language = useLanguage();
  return (
    <Card title={t('admin.auditTrail')}>
      {trail.length === 0 ? (
        <Text tone="muted">{t('admin.noAudit')}</Text>
      ) : (
        trail.map((row) => (
          <View key={row.auditId} className="gap-s1">
            <Text variant="bodyStrong">{auditWords(row.action, t)}</Text>
            <Text variant="small" tone="muted">
              {`${row.actorName ?? t('admin.automatic')} · ${formatDhakaDateTime(row.at, language)}`}
            </Text>
            {row.reason ? <Text variant="small">{t('admin.reasonLine', { reason: row.reason })}</Text> : null}
          </View>
        ))
      )}
    </Card>
  );
}
