/**
 * SCR-A08 · Free-tier usage (specs §3 SCR-A08, PRD F-911 and §7, ADRs §3, story A13; Q-067). One card per service:
 * the measured value against its free limit with a bar and the S-30 status, or the free limit in words, and always
 * the provider's own dashboard. A real admin types the EAS Update users each month. Then the degradation order and
 * what is degraded now.
 */
import { api } from '@convex/_generated/api';
import { useMutation, useQuery } from 'convex/react';
import type { FunctionReturnType } from 'convex/server';
import { useState, type ReactNode } from 'react';
import { Linking, useWindowDimensions, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';

import { Banner, Button, Chip, Input, Screen, SkeletonCard, Text, useLanguage, useToast } from '@/components';
import { ExternalLink } from '@/components/icons';
import { formatCalendarDate, formatDhakaDeadline, formatMonth } from '@/lib/dates';
import { errorMessage } from '@/lib/errors';
import { intlLocale, type Language } from '@/lib/language';
import { useNow } from '@/lib/useNow';
import { breakpoints, colors } from '@/theme/tokens';

import { aiFeatureWords } from './words';

export type UsageData = FunctionReturnType<typeof api.admin.usage.get>;
type Row = UsageData['rows'][number];

/** Counted by the nightly job: shown as "not counted yet" until its first run. */
const NIGHTLY = new Set<Row['service']>(['convexCalls', 'convexStorage', 'convexFiles', 'push']);
const BYTES = new Set<Row['service']>(['convexStorage', 'convexFiles']);

export function UsageScreen() {
  const usage = useQuery(api.admin.usage.get, {});
  return usage === undefined ? <UsageLoading /> : <UsageView usage={usage} />;
}

function UsageLoading() {
  const { t } = useTranslation();
  return (
    <Screen title={t('admin.usage')} wide>
      <SkeletonCard />
      <SkeletonCard />
    </Screen>
  );
}

export function UsageView({ usage }: { usage: UsageData }) {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const wide = width >= breakpoints.lg;
  // Wide: two cards to a line, read left to right in the ADRs §3 order; a phone: one column.
  const lines: Row[][] = [];
  for (let i = 0; i < usage.rows.length; i += wide ? 2 : 1) lines.push(usage.rows.slice(i, i + (wide ? 2 : 1)));
  return (
    <Screen title={t('admin.usage')} wide>
      <Text tone="muted">{t('admin.usageIntro')}</Text>
      {usage.canChange ? null : <Banner kind="info" text={t('admin.usagePracticeNote')} />}
      <Degradation usage={usage} />
      <View className="gap-s3">
        {lines.map((line) => (
          <View key={line[0]?.service} className={wide ? 'flex-row gap-s3' : 'gap-s3'}>
            {line.map((row) => (
              <View key={row.service} className={wide ? 'flex-1' : undefined}>
                <ServiceCard row={row} usage={usage} fill={wide} />
              </View>
            ))}
            {wide && line.length === 1 ? <View className="flex-1" /> : null}
          </View>
        ))}
      </View>
    </Screen>
  );
}

function Card({ children, fill = false }: { children: ReactNode; fill?: boolean }) {
  return <View className={`gap-s2 rounded-md border border-line bg-app p-s4${fill ? ' flex-1' : ''}`}>{children}</View>;
}

const serviceWords = (service: Row['service'], t: TFunction) => t(`admin.usageService.${service}`);

function formatBytes(bytes: number, language: Language): string {
  const number = new Intl.NumberFormat(intlLocale(language), { maximumFractionDigits: 1 });
  if (bytes >= 1e9) return `${number.format(bytes / 1e9)} GB`;
  if (bytes >= 1e6) return `${number.format(bytes / 1e6)} MB`;
  if (bytes >= 1e3) return `${number.format(bytes / 1e3)} KB`;
  return `${number.format(bytes)} B`;
}

const STATUS_TONE = { ok: 'success', warn: 'warning', critical: 'brand' } as const;
const STATUS_COLOR = { ok: colors.status.successText, warn: colors.status.warning, critical: colors.brand.primary };

function ServiceCard({ row, usage, fill }: { row: Row; usage: UsageData; fill: boolean }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const number = new Intl.NumberFormat(intlLocale(language));
  const amount = (n: number) => (BYTES.has(row.service) ? formatBytes(n, language) : number.format(n));
  const name = serviceWords(row.service, t);
  const { meter } = row;

  return (
    <Card fill={fill}>
      <View className="flex-row flex-wrap items-center justify-between gap-s2">
        <Text variant="bodyStrong" className="flex-shrink">
          {name}
        </Text>
        {meter ? (
          <Chip
            label={
              meter.status === 'ok'
                ? t('admin.usageOk')
                : t(meter.status === 'warn' ? 'admin.usageWarn' : 'admin.usageCritical', {
                    pct: number.format(meter.status === 'warn' ? usage.warnPct : usage.criticalPct),
                  })
            }
            tone={STATUS_TONE[meter.status]}
          />
        ) : null}
      </View>

      {meter ? (
        <View className="gap-s1">
          <Text variant="small">
            {`${t('admin.usageOfLimit', { used: amount(meter.used), limit: amount(meter.limit) })} · ${number.format(meter.pct)}%`}
          </Text>
          <View aria-hidden className="h-2 overflow-hidden rounded-full bg-surface">
            <View
              className="h-2 rounded-full"
              style={{ width: `${Math.min(100, meter.pct)}%`, backgroundColor: STATUS_COLOR[meter.status] }}
            />
          </View>
        </View>
      ) : row.limit !== null ? (
        <Text variant="small">{t('admin.usageFreeLimit', { limit: amount(row.limit) })}</Text>
      ) : (
        <Text variant="small">{t(`admin.usageLimit.${row.service as 'convexCalls'}`)}</Text>
      )}

      <Detail row={row} usage={usage} />

      {NIGHTLY.has(row.service) ? (
        <Text variant="small" tone="muted">
          {row.measuredFor
            ? t('admin.usageMeasuredFor', { date: formatCalendarDate(row.measuredFor, language) })
            : t('admin.usageNotYet')}
        </Text>
      ) : null}

      {row.service === 'easUpdate' ? <EasUpdateUsers row={row} usage={usage} /> : null}

      <Button
        label={t('admin.usageOpenDashboard')}
        accessibilityRole="link"
        accessibilityLabel={`${t('admin.usageOpenDashboard')}: ${name}`}
        icon={ExternalLink}
        variant="ghost"
        size="sm"
        onPress={() => void Linking.openURL(row.link)}
      />
    </Card>
  );
}

function Detail({ row, usage }: { row: Row; usage: UsageData }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const now = useNow(60_000);
  const number = new Intl.NumberFormat(intlLocale(language));
  const detail = row.detail;
  if (!detail) return null;
  switch (detail.kind) {
    case 'requests':
      return <Text variant="small">{t('admin.usageRequests', { n: number.format(detail.posted) })}</Text>;
    case 'events':
      return <Text variant="small">{t('admin.usageEvents', { n: number.format(detail.rows) })}</Text>;
    case 'push':
      return (
        <Text variant="small">
          {t('admin.usagePush', {
            expo: number.format(detail.expo),
            web: number.format(detail.web),
            failed: number.format(detail.failed),
          })}
        </Text>
      );
    case 'model':
      return (
        <Text variant="small" tone="muted">
          {`${detail.model} · ${t('admin.aiResets', { time: formatDhakaDeadline(usage.aiResetsAt, now, language) })}`}
        </Text>
      );
    case 'eas':
      return (
        <Text variant="small" tone="muted">
          {t('admin.usageMonthlyUsers', { month: formatMonth(detail.month, language) })}
        </Text>
      );
  }
}

/** This month's count from the Expo dashboard (no free API); a real admin only. */
function EasUpdateUsers({ row, usage }: { row: Row; usage: UsageData }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const toast = useToast();
  const save = useMutation(api.admin.usage.setEasUpdateUsers);
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const month = formatMonth(usage.month, language);
  const current = row.measuredFor === usage.month;

  const submit = async () => {
    const digits = value.trim().replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)));
    if (!/^\d{1,8}$/.test(digits)) {
      setError(t('admin.usageEasInvalid'));
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await save({ users: Number(digits) });
      setValue('');
      toast.show(t('admin.done'));
    } catch (e) {
      const message = errorMessage(e);
      setError(t(message.key, message.params ?? {}));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View className="gap-s2">
      {current ? null : (
        <Text variant="small" tone="warning">
          {t('admin.usageEasMissing', { month })}
        </Text>
      )}
      {usage.canChange ? (
        <View className="gap-s2">
          <Input
            label={t('admin.usageEasField', { month })}
            value={value}
            onChangeText={setValue}
            keyboardType="number-pad"
            inputMode="numeric"
            maxLength={8}
            {...(error ? { error } : {})}
            onSubmitEditing={() => void submit()}
          />
          <Button label={t('common.save')} variant="secondary" size="sm" loading={busy} onPress={() => void submit()} />
        </View>
      ) : null}
    </View>
  );
}

function Degradation({ usage }: { usage: UsageData }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const number = new Intl.NumberFormat(intlLocale(language));
  const steps = [t('admin.usageDegrade.ai'), t('admin.usageDegrade.images'), t('admin.usageDegrade.pages')];
  const { aiOff, aiState } = usage.degraded;
  const now: string[] = [];
  if (aiOff.length > 0)
    now.push(t('admin.aiAlertOff', { features: aiOff.map((f) => aiFeatureWords(f, t)).join(', ') }));
  if (aiState !== 'under') now.push(t(aiState === 'over' ? 'admin.aiStateNote.over' : 'admin.aiStateNote.full'));

  return (
    <Card>
      <Text variant="heading">{t('admin.usageDegradation')}</Text>
      <View className="gap-s1" accessibilityRole="list">
        {steps.map((step, index) => (
          <Text key={step} variant="small" role="listitem">{`${number.format(index + 1)}. ${step}`}</Text>
        ))}
      </View>
      <Text variant="small" tone="muted">
        {t('admin.usageCorePath')}
      </Text>
      <Text variant="bodyStrong" className="pt-s2">
        {t('admin.usageDegradedNow')}
      </Text>
      {now.length === 0 ? (
        <Text variant="small">{t('admin.usageNothingDegraded')}</Text>
      ) : (
        now.map((line) => (
          <Text key={line} variant="small" tone="warning">
            {line}
          </Text>
        ))
      )}
    </Card>
  );
}
