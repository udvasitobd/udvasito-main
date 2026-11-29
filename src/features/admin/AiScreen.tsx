/**
 * SCR-A07 · AI controls (specs §3 SCR-A07, PRD F-902 and §6.3, story A04; Q-066). Each AI feature this version has:
 * its switch (it acts at once, for everyone), calls and failures since the free limit last reset, and its last error.
 * Then each model's use of its free daily limit against the cut-off, and the AI log of the caller's world with the
 * redacted input. A practice admin sees the switches read-only.
 */
import { api } from '@convex/_generated/api';
import { usePaginatedQuery, useMutation, useQuery } from 'convex/react';
import type { FunctionReturnType } from 'convex/server';
import { useState, type ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Banner, Button, Chip, Screen, SkeletonCard, SwitchRow, Text, useLanguage, useToast } from '@/components';
import { formatDhakaDateTime, formatDhakaDeadline } from '@/lib/dates';
import { errorMessage } from '@/lib/errors';
import { intlLocale } from '@/lib/language';
import { useNow } from '@/lib/useNow';
import { breakpoints, colors } from '@/theme/tokens';

import { aiErrorWords, aiFeatureWords } from './words';

const LOG_PAGE = 20;

export type AiStatus = FunctionReturnType<typeof api.admin.ai.status>;
export type AiLogRow = FunctionReturnType<typeof api.admin.ai.log>['page'][number];

export function AiScreen() {
  const { t } = useTranslation();
  const status = useQuery(api.admin.ai.status, {});
  const log = usePaginatedQuery(api.admin.ai.log, {}, { initialNumItems: LOG_PAGE });

  return (
    <Screen title={t('admin.ai')} wide>
      {status === undefined ? <SkeletonCard /> : <AiView status={status} />}
      <Card title={t('admin.aiLog')}>
        {status ? (
          <Text variant="small" tone="muted">
            {t('admin.aiLogNote', { days: status.logDays })}
          </Text>
        ) : null}
        {log.status === 'LoadingFirstPage' ? <SkeletonCard /> : <AiLog rows={log.results} />}
        {log.status === 'CanLoadMore' || log.status === 'LoadingMore' ? (
          <Button
            label={t('admin.showMore')}
            variant="secondary"
            loading={log.status === 'LoadingMore'}
            onPress={() => log.loadMore(LOG_PAGE)}
          />
        ) : null}
      </Card>
    </Screen>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View className="gap-s3 rounded-md border border-line bg-app p-s4">
      <Text variant="heading">{title}</Text>
      {children}
    </View>
  );
}

export function AiView({ status }: { status: AiStatus }) {
  const { width } = useWindowDimensions();
  const wide = width >= breakpoints.lg;
  return (
    <View className={wide ? 'flex-row items-start gap-s4' : 'gap-s4'}>
      <View className={wide ? 'flex-1' : undefined}>
        <Features status={status} />
      </View>
      <View className={wide ? 'flex-1' : undefined}>
        <Usage status={status} />
      </View>
    </View>
  );
}

function Features({ status }: { status: AiStatus }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const toast = useToast();
  const setFeature = useMutation(api.admin.ai.setFeature);
  const [busy, setBusy] = useState(false);
  const number = new Intl.NumberFormat(intlLocale(language));

  const change = async (feature: AiStatus['features'][number]['feature'], enabled: boolean) => {
    if (busy) return;
    setBusy(true);
    try {
      await setFeature({ feature, enabled });
      toast.show(t('admin.done'));
    } catch (error) {
      const message = errorMessage(error);
      toast.show(t(message.key, message.params ?? {}));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card title={t('admin.aiFeatures')}>
      {status.canChange ? null : <Banner kind="info" text={t('admin.aiPracticeNote')} />}
      {status.features.map((f, index) => (
        <View key={f.feature} className={index > 0 ? 'gap-s1 border-t border-line pt-s3' : 'gap-s1'}>
          {status.canChange ? (
            <SwitchRow
              label={aiFeatureWords(f.feature, t)}
              value={f.enabled}
              helper={t(f.enabled ? 'admin.aiOn' : 'admin.aiOff')}
              onChange={(enabled) => void change(f.feature, enabled)}
            />
          ) : (
            <View className="gap-s2">
              <Text>{aiFeatureWords(f.feature, t)}</Text>
              <View className="flex-row">
                <Chip label={t(f.enabled ? 'admin.aiOn' : 'admin.aiOff')} tone={f.enabled ? 'success' : 'warning'} />
              </View>
            </View>
          )}
          <Text variant="small">{t('admin.aiCallsToday', { n: number.format(f.callsToday) })}</Text>
          <Text variant="small">{t('admin.aiFailuresToday', { n: number.format(f.failuresToday) })}</Text>
          <Text variant="small" tone="muted">
            {f.lastError
              ? t('admin.aiLastError', {
                  kind: aiErrorWords(f.lastError.kind, t),
                  time: formatDhakaDateTime(f.lastError.at, language),
                })
              : t('admin.aiNoErrors', { days: number.format(status.logDays) })}
          </Text>
        </View>
      ))}
    </Card>
  );
}

const STATE_TONE = { under: 'success', over: 'warning', full: 'brand' } as const;
const STATE_COLOR = { under: colors.status.successText, over: colors.status.warning, full: colors.brand.primary };

function Usage({ status }: { status: AiStatus }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const now = useNow(60_000);
  const models = [
    { label: t('admin.aiModelLite'), ...status.lite },
    { label: t('admin.aiModelFlash'), ...status.flash },
  ];
  const number = new Intl.NumberFormat(intlLocale(language));
  return (
    <Card title={t('admin.aiUsage')}>
      {models.map((m) => {
        const share = m.limit > 0 ? Math.min(1, m.used / m.limit) : 1;
        return (
          <View key={m.label} className="gap-s2">
            <View>
              <Text variant="bodyStrong">{m.label}</Text>
              <Text variant="small" tone="muted">
                {m.model}
              </Text>
            </View>
            <Text variant="small">
              {t('admin.aiUsed', { used: number.format(m.used), limit: number.format(m.limit) })}
            </Text>
            <View aria-hidden className="h-2 overflow-hidden rounded-full bg-surface">
              <View
                className="h-2 rounded-full"
                style={{ width: `${Math.round(share * 100)}%`, backgroundColor: STATE_COLOR[m.state] }}
              />
            </View>
            <View className="flex-row">
              <Chip
                label={t(`admin.aiState.${m.state}`, { pct: number.format(status.fallbackPct) })}
                tone={STATE_TONE[m.state]}
              />
            </View>
            {m.state === 'under' ? null : (
              <Text variant="small">{t(m.state === 'over' ? 'admin.aiStateNote.over' : 'admin.aiStateNote.full')}</Text>
            )}
          </View>
        );
      })}
      <Text variant="small" tone="muted">
        {t('admin.aiResets', { time: formatDhakaDeadline(status.resetsAt, now, language) })}
      </Text>
    </Card>
  );
}

export function AiLog({ rows }: { rows: readonly AiLogRow[] }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const seconds = new Intl.NumberFormat(intlLocale(language), { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  if (rows.length === 0) return <Text tone="muted">{t('admin.aiLogEmpty')}</Text>;
  return (
    <View className="gap-s3">
      {rows.map((row) => (
        <View key={row.callId} className="gap-s2 rounded-md border border-line p-s3">
          <View className="flex-row flex-wrap items-center gap-s2">
            <Text variant="bodyStrong">{aiFeatureWords(row.feature, t)}</Text>
            <Chip
              label={
                row.ok
                  ? t('admin.aiOk')
                  : `${t('admin.aiFailed')}${row.errorKind ? ` · ${aiErrorWords(row.errorKind, t)}` : ''}`
              }
              tone={row.ok ? 'success' : 'warning'}
            />
            <Text variant="small" tone="muted">
              {t('admin.aiLatency', { s: seconds.format(row.latencyMs / 1000) })}
            </Text>
          </View>
          <Text variant="small" tone="muted">
            {`${formatDhakaDateTime(row.at, language)} · ${row.model}`}
          </Text>
          <LogText label={t('admin.aiInput')} text={row.input} />
          {row.output ? <LogText label={t('admin.aiOutput')} text={row.output} /> : null}
        </View>
      ))}
    </View>
  );
}

function LogText({ label, text }: { label: string; text: string }) {
  return (
    <View className="gap-s1">
      <Text variant="small" className="font-semibold">
        {label}
      </Text>
      <Text variant="small" className="rounded-sm bg-surface p-s2 font-mono">
        {text}
      </Text>
    </View>
  );
}
