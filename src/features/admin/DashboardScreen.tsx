/**
 * SCR-A01 · Dashboard · `/admin` (specs §3.6, story A01; Q-063). Everything comes from the stats snapshot computed
 * every 5 minutes (`admin.dashboard.get`) — never a live scan — and never includes practice data. "Waiting over
 * 15 min" is counted here with the phone's clock, so it stays right between two runs.
 * Desktop: two columns from 1024 px; phones: one column.
 */
import { api } from '@convex/_generated/api';
import type { BloodGroup } from '@convex/rules/compatibility';
import { useMutation, useQuery } from 'convex/react';
import type { FunctionReturnType } from 'convex/server';
import { router, type Href } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Polyline } from 'react-native-svg';
import { useTranslation } from 'react-i18next';

import {
  Banner,
  Button,
  Chip,
  groupLabel,
  ListGroup,
  ListRow,
  Screen,
  SkeletonCard,
  Text,
  useLanguage,
  useToast,
} from '@/components';
import {
  Check,
  FlaskConical,
  Gauge,
  History,
  Minus,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  TriangleAlert,
  Users,
  X,
} from '@/components/icons';
import { formatCalendarDate, formatDhakaDeadline, toBanglaDigits } from '@/lib/dates';
import { errorMessage } from '@/lib/errors';
import type { Language } from '@/lib/language';
import { useNow } from '@/lib/useNow';
import { cn } from '@/lib/cn';
import { breakpoints, colors } from '@/theme/tokens';

import {
  barHeight,
  coverageState,
  gapHours,
  hourRanges,
  roundMinutes,
  roundSeconds,
  sparkPoints,
  TARGET_FIRST_ACCEPT_MIN,
  TARGET_FIRST_WAVE_SEC,
  waitingCount,
  type CoverageState,
} from './dashboardMath';
import { aiFeatureWords } from './words';

export type Dashboard = NonNullable<FunctionReturnType<typeof api.admin.dashboard.get>>;
type Stats = Dashboard['stats'];

const num = (n: number, language: Language) => (language === 'bn' ? toBanglaDigits(String(n)) : String(n));

export function DashboardScreen({ root = false }: { root?: boolean }) {
  const { t } = useTranslation();
  const dashboard = useQuery(api.admin.dashboard.get);
  return (
    <Screen root={root} title={t('admin.dashboard')} wide>
      <DashboardView dashboard={dashboard} />
    </Screen>
  );
}

/** The dashboard's content for a snapshot (`undefined` while loading, `null` before the first stats run). */
export function DashboardView({ dashboard }: { dashboard: Dashboard | null | undefined }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const now = useNow(30_000);
  const { width } = useWindowDimensions();
  const twoColumns = width >= breakpoints.lg;

  if (dashboard === undefined) return <SkeletonCard />;
  if (dashboard === null) return <Preparing />;
  return (
    <>
      <View className="flex-row flex-wrap items-center gap-s2">
        <Text variant="small" tone="muted">
          {t('admin.updatedAt', { time: formatDhakaDeadline(dashboard.computedAt, now, language) })}
        </Text>
        <Chip label={t('admin.realOnly')} tone="info" icon={ShieldCheck} />
      </View>
      <View className={cn('gap-s4', twoColumns && 'flex-row flex-wrap')}>
        <Column twoColumns={twoColumns}>
          <LiveNow stats={dashboard.stats} now={now} />
          <Speed stats={dashboard.stats} />
          <Participation stats={dashboard.stats} />
          <Alerts stats={dashboard.stats} />
        </Column>
        <Column twoColumns={twoColumns}>
          <Pool stats={dashboard.stats} />
          <Funnel funnel={dashboard.stats.funnel} title={t('admin.funnel')} note={t('admin.funnelNote')} />
          <Coverage stats={dashboard.stats} />
          <Tools moderationOpen={dashboard.stats.moderationOpen} />
        </Column>
      </View>
    </>
  );
}

function Column({ twoColumns, children }: { twoColumns: boolean; children: ReactNode }) {
  return <View className={cn('gap-s4', twoColumns && 'min-w-0 flex-1')}>{children}</View>;
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View className="gap-s3 rounded-md border border-line bg-app p-s4">
      <Text variant="heading">{title}</Text>
      {children}
    </View>
  );
}

function Preparing() {
  const { t } = useTranslation();
  const toast = useToast();
  const recompute = useMutation(api.admin.dashboard.recompute);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      await recompute({});
      toast.show(t('admin.recomputing'));
    } catch (error) {
      const message = errorMessage(error);
      toast.show(t(message.key, message.params ?? {}));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Banner
      kind="info"
      title={t('admin.statsPreparing')}
      text={t('admin.statsPreparingBody')}
      action={
        <Button label={t('admin.recompute')} size="sm" variant="secondary" loading={busy} onPress={() => void run()} />
      }
    />
  );
}

// ── Live now ────────────────────────────────────────────────────────────────

function Tile({ label, value, alert = false }: { label: string; value: string; alert?: boolean }) {
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${value}`}
      className={cn('min-w-[30%] flex-1 gap-s1 rounded-sm p-s3', alert ? 'bg-danger-bg' : 'bg-surface')}
    >
      <View className="flex-row items-center gap-s1">
        {alert ? <TriangleAlert size={16} color={colors.status.error} aria-hidden /> : null}
        <Text variant="small" tone={alert ? 'danger' : 'muted'} className="flex-1">
          {label}
        </Text>
      </View>
      <Text variant="title" tone={alert ? 'danger' : 'default'}>
        {value}
      </Text>
    </View>
  );
}

function LiveNow({ stats, now }: { stats: Stats; now: number }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const waiting = waitingCount(stats.liveNow.unconfirmedSince, now);
  return (
    <Card title={t('admin.liveNow')}>
      <View className="flex-row flex-wrap gap-s2">
        <Tile label={t('admin.openRequests')} value={num(stats.liveNow.open, language)} />
        <Tile label={t('admin.waiting15')} value={num(waiting, language)} alert={waiting > 0} />
        <Tile label={t('admin.volunteersOnDuty')} value={num(stats.liveNow.volunteersOnDuty, language)} />
      </View>
    </Card>
  );
}

// ── Donor pool ──────────────────────────────────────────────────────────────

const BAR_HEIGHT = 120;

function Pool({ stats }: { stats: Stats }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const [table, setTable] = useState(false);
  const { pool } = stats;
  const max = Math.max(0, ...pool.byGroup.map((g) => g.live));
  return (
    <Card title={t('admin.bloodPool')}>
      <View className="gap-s1">
        <Text variant="bodyStrong">{`${t('admin.donorsLive')}: ${num(pool.live, language)}`}</Text>
        <Text>{`${t('admin.availableNow')}: ${num(pool.availableNow, language)}`}</Text>
      </View>
      {table ? (
        <PoolTable byGroup={pool.byGroup} />
      ) : (
        <>
          <View className="flex-row items-end gap-s1" accessibilityElementsHidden={false}>
            {pool.byGroup.map((g) => (
              <PoolBar key={g.group} group={g.group} live={g.live} available={g.availableNow} max={max} />
            ))}
          </View>
          <Text variant="caption" tone="muted">
            {t('admin.poolLegend')}
          </Text>
        </>
      )}
      <Button
        label={t(table ? 'admin.showChart' : 'admin.showTable')}
        size="sm"
        variant="ghost"
        onPress={() => setTable((v) => !v)}
      />
    </Card>
  );
}

function PoolBar({ group, live, available, max }: { group: BloodGroup; live: number; available: number; max: number }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const label = `${groupLabel(group)}: ${t('admin.donorsLive')} ${num(live, language)}, ${t('admin.availableNow')} ${num(available, language)}`;
  return (
    <View accessible accessibilityLabel={label} className="flex-1 items-center gap-s1">
      <Text variant="caption">{num(live, language)}</Text>
      <View className="w-full justify-end" style={{ height: BAR_HEIGHT }}>
        {live > 0 ? (
          <View
            className="w-full justify-end overflow-hidden rounded-t-sm border border-brand-primary bg-brand-primarySoft"
            style={{ height: barHeight(live, max, BAR_HEIGHT) }}
          >
            <View className="w-full bg-brand-primary" style={{ height: barHeight(available, max, BAR_HEIGHT) }} />
          </View>
        ) : null}
      </View>
      <Text variant="small" className="font-semibold">
        {groupLabel(group)}
      </Text>
    </View>
  );
}

function PoolTable({ byGroup }: { byGroup: Stats['pool']['byGroup'] }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const row = 'flex-row border-b border-line py-s2';
  return (
    <View accessibilityRole="list">
      <View className={row}>
        <Text variant="small" className="flex-1 font-semibold">
          {t('admin.group')}
        </Text>
        <Text variant="small" className="flex-1 text-right font-semibold">
          {t('admin.donorsLive')}
        </Text>
        <Text variant="small" className="flex-1 text-right font-semibold">
          {t('admin.availableNow')}
        </Text>
      </View>
      {byGroup.map((g) => (
        <View key={g.group} className={row} accessibilityRole="text">
          <Text className="flex-1">{groupLabel(g.group)}</Text>
          <Text className="flex-1 text-right">{num(g.live, language)}</Text>
          <Text className="flex-1 text-right">{num(g.availableNow, language)}</Text>
        </View>
      ))}
    </View>
  );
}

// ── Speed ───────────────────────────────────────────────────────────────────

function Speed({ stats }: { stats: Stats }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const { week, month } = stats.speed;
  const seconds = (v: number | null) =>
    v === null ? t('admin.noData') : t('admin.seconds', { n: num(roundSeconds(v), language) });
  const minutes = (v: number | null) =>
    v === null ? t('admin.noData') : t('admin.minutes', { n: num(roundMinutes(v), language) });
  return (
    <Card title={t('admin.speed')}>
      <Measure
        title={t('admin.firstWave')}
        target={t('admin.firstWaveTarget')}
        rows={[
          {
            period: t('admin.last7'),
            value: seconds(week.firstWaveSec),
            met: met(week.firstWaveSec, TARGET_FIRST_WAVE_SEC),
            n: week.firstWaveCount,
          },
          {
            period: t('admin.last30'),
            value: seconds(month.firstWaveSec),
            met: met(month.firstWaveSec, TARGET_FIRST_WAVE_SEC),
            n: month.firstWaveCount,
          },
        ]}
      />
      <Measure
        title={t('admin.firstAccept')}
        target={t('admin.firstAcceptTarget')}
        rows={[
          {
            period: t('admin.last7'),
            value: minutes(week.firstAcceptMin),
            met: met(week.firstAcceptMin, TARGET_FIRST_ACCEPT_MIN),
            n: week.firstAcceptCount,
          },
          {
            period: t('admin.last30'),
            value: minutes(month.firstAcceptMin),
            met: met(month.firstAcceptMin, TARGET_FIRST_ACCEPT_MIN),
            n: month.firstAcceptCount,
          },
        ]}
      />
    </Card>
  );
}

const met = (value: number | null, target: number) => (value === null ? null : value <= target);

type MeasureRow = { period: string; value: string; met: boolean | null; n: number };

function Measure({ title, target, rows }: { title: string; target: string; rows: MeasureRow[] }) {
  const { t } = useTranslation();
  const language = useLanguage();
  return (
    <View className="gap-s2">
      <View>
        <Text variant="bodyStrong">{title}</Text>
        <Text variant="small" tone="muted">
          {target}
        </Text>
      </View>
      <View className="flex-row flex-wrap gap-s2">
        {rows.map((row) => (
          <View key={row.period} className="min-w-[45%] flex-1 gap-s1 rounded-sm bg-surface p-s3">
            <Text variant="small" tone="muted">
              {row.period}
            </Text>
            <View className="flex-row items-center gap-s1">
              {row.met === true ? <Check size={18} color={colors.status.successText} aria-hidden /> : null}
              {row.met === false ? <TriangleAlert size={18} color={colors.status.warning} aria-hidden /> : null}
              <Text variant="heading" tone={row.met === true ? 'success' : row.met === false ? 'warning' : 'default'}>
                {row.value}
              </Text>
            </View>
            {row.n > 0 ? (
              <Text variant="caption" tone="muted">
                {t('admin.basedOn', { n: num(row.n, language) })}
              </Text>
            ) : null}
          </View>
        ))}
      </View>
    </View>
  );
}

// ── Funnel ──────────────────────────────────────────────────────────────────

const STEPS = [
  'published',
  'notified',
  'opened',
  'accepted',
  'contactShared',
  'reportedByRequester',
  'confirmedByDonor',
] as const;

/** The request-to-donation funnel; also the practice funnel on SCR-A09, which is kept apart from the real one. */
export function Funnel({ funnel, title, note }: { funnel: Stats['funnel']; title: string; note: string }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const { steps, responseRatePct } = funnel;
  const top = steps.published;
  return (
    <Card title={title}>
      <Text variant="small" tone="muted">
        {note}
      </Text>
      <View className="gap-s2">
        {STEPS.map((step) => {
          const n = steps[step];
          const label = t(`admin.step.${step}`);
          return (
            <View key={step} accessible accessibilityLabel={`${label}: ${num(n, language)}`} className="gap-s1">
              <View className="flex-row gap-s2">
                <Text variant="small" className="flex-1">
                  {label}
                </Text>
                <Text variant="small" className="font-semibold">
                  {num(n, language)}
                </Text>
              </View>
              <View className="h-2 w-full overflow-hidden rounded-pill bg-surface">
                <View
                  className="h-full rounded-pill bg-brand-navy"
                  style={{ width: `${top > 0 ? Math.round((n / top) * 100) : 0}%` }}
                />
              </View>
            </View>
          );
        })}
      </View>
      {responseRatePct !== null ? (
        <Text variant="bodyStrong">{t('admin.responseRate', { pct: num(responseRatePct, language) })}</Text>
      ) : null}
    </Card>
  );
}

// ── Participation ───────────────────────────────────────────────────────────

const SPARK_HEIGHT = 64;

function Participation({ stats }: { stats: Stats }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const { participation, pool } = stats;
  const [width, setWidth] = useState(0);
  const days = participation.newDonorsByDay;
  const total = days.reduce((sum, d) => sum + d.n, 0);
  const onLayout = (e: LayoutChangeEvent) => setWidth(Math.floor(e.nativeEvent.layout.width));
  return (
    <Card title={t('admin.participation')}>
      <Text variant="bodyStrong">{`${t('admin.donorsLive')}: ${num(participation.donorsLive, language)}`}</Text>
      {pool.freshnessPct !== null ? (
        <Text>
          {t('admin.freshness', { days: num(pool.freshDays, language), pct: num(pool.freshnessPct, language) })}
        </Text>
      ) : null}
      <Text>{t('admin.newDonors30', { n: num(total, language) })}</Text>
      <View
        onLayout={onLayout}
        accessible
        accessibilityRole="image"
        accessibilityLabel={`${t('admin.newDonorsChart')}: ${num(total, language)}`}
        style={{ height: SPARK_HEIGHT }}
        className="w-full rounded-sm bg-surface"
      >
        {width > 0 ? (
          <Svg width={width} height={SPARK_HEIGHT}>
            <Polyline
              points={sparkPoints(
                days.map((d) => d.n),
                width,
                SPARK_HEIGHT,
              )}
              fill="none"
              stroke={colors.brand.primary}
              strokeWidth={2}
              strokeLinejoin="round"
            />
          </Svg>
        ) : null}
      </View>
      {days.length > 0 ? (
        <View className="flex-row justify-between">
          <Text variant="caption" tone="muted">
            {formatCalendarDate(days[0]!.day, language)}
          </Text>
          <Text variant="caption" tone="muted">
            {formatCalendarDate(days[days.length - 1]!.day, language)}
          </Text>
        </View>
      ) : null}
      <Text>{t('admin.registrations', { n: num(participation.registrations, language) })}</Text>
      {participation.campaignSignups.length > 0 ? (
        <View className="gap-s1">
          <Text variant="small" tone="muted">
            {t('admin.campaigns')}
          </Text>
          <View className="flex-row flex-wrap gap-s2">
            {participation.campaignSignups.map((c) => (
              <Chip key={c.code} label={`${c.code} · ${num(c.n, language)}`} />
            ))}
          </View>
        </View>
      ) : null}
    </Card>
  );
}

// ── Volunteer coverage ──────────────────────────────────────────────────────

const CELL: Record<CoverageState, { bg: string; icon: typeof Check | null; color: string }> = {
  full: { bg: 'bg-success-bg border-success', icon: Check, color: colors.status.successText },
  some: { bg: 'bg-warning-bg border-warning', icon: Minus, color: colors.status.warning },
  none: { bg: 'bg-danger-bg border-brand-primary', icon: X, color: colors.status.error },
  noData: { bg: 'bg-app border-line border-dashed', icon: null, color: colors.text.muted },
};

const LEGEND: { state: CoverageState; key: string }[] = [
  { state: 'full', key: 'admin.coverageLegendFull' },
  { state: 'some', key: 'admin.coverageLegendSome' },
  { state: 'none', key: 'admin.coverageLegendNone' },
  { state: 'noData', key: 'admin.coverageLegendNoData' },
];

function Coverage({ stats }: { stats: Stats }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const hour = (h: number) => {
    const text = String(h).padStart(2, '0');
    return language === 'bn' ? toBanglaDigits(text) : text;
  };
  const gaps = gapHours(stats.coverage);
  const anyData = stats.coverage.some((h) => h.sampledDays > 0);
  const rows = [stats.coverage.slice(0, 12), stats.coverage.slice(12, 24)];
  return (
    <Card title={t('admin.coverage')}>
      <Text variant="small" tone="muted">
        {t('admin.coverageNote')}
      </Text>
      {rows.map((row, i) => (
        <View key={i} className="flex-row gap-s1">
          {row.map((h) => {
            const state = coverageState(h);
            const cell = CELL[state];
            const label =
              state === 'noData'
                ? t('admin.coverageHourNoData', { hour: hour(h.hour) })
                : t('admin.coverageHour', {
                    hour: hour(h.hour),
                    covered: num(h.coveredDays, language),
                    days: num(h.sampledDays, language),
                  });
            return (
              <View key={h.hour} accessible accessibilityLabel={label} className="flex-1 items-center gap-s1">
                <View className={cn('h-8 w-full items-center justify-center rounded-sm border', cell.bg)}>
                  {cell.icon ? <cell.icon size={14} color={cell.color} strokeWidth={2.5} aria-hidden /> : null}
                </View>
                <Text variant="caption" tone="muted">
                  {hour(h.hour)}
                </Text>
              </View>
            );
          })}
        </View>
      ))}
      <View className="flex-row flex-wrap gap-s3">
        {LEGEND.map(({ state, key }) => {
          const cell = CELL[state];
          return (
            <View key={state} className="flex-row items-center gap-s1">
              <View className={cn('h-4 w-4 items-center justify-center rounded-sm border', cell.bg)}>
                {cell.icon ? <cell.icon size={10} color={cell.color} strokeWidth={3} aria-hidden /> : null}
              </View>
              <Text variant="caption">{t(key)}</Text>
            </View>
          );
        })}
      </View>
      {anyData ? (
        <Text>
          {gaps.length > 0
            ? t('admin.coverageGaps', {
                hours: language === 'bn' ? toBanglaDigits(hourRanges(gaps)) : hourRanges(gaps),
              })
            : t('admin.coverageFull')}
        </Text>
      ) : null}
    </Card>
  );
}

// ── Alerts and tools ────────────────────────────────────────────────────────

function Alerts({ stats }: { stats: Stats }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const ai = useQuery(api.admin.ai.status, {});
  const usage = useQuery(api.admin.usage.get, {});
  const items: string[] = [];
  if (stats.moderationOpen > 0) items.push(t('admin.moderationOpen', { n: num(stats.moderationOpen, language) }));
  // Usage warnings (SCR-A08, Q-067): from the S-30 warning share; the Gemini models are the AI alert's.
  for (const row of usage?.rows ?? []) {
    if (!row.meter || row.meter.status === 'ok' || row.service === 'geminiLite' || row.service === 'geminiFlash') {
      continue;
    }
    items.push(
      t('admin.usageAlert', { service: t(`admin.usageService.${row.service}`), pct: num(row.meter.pct, language) }),
    );
  }
  if (ai) {
    // AI status (Q-066): a feature switched off, and today's free use from the PRD §6.3 cut-off.
    const off = ai.features.filter((f) => !f.enabled).map((f) => aiFeatureWords(f.feature, t));
    if (off.length > 0) items.push(t('admin.aiAlertOff', { features: off.join(', ') }));
    if (ai.lite.state !== 'under') {
      const pct = ai.lite.limit > 0 ? Math.floor((ai.lite.used * 100) / ai.lite.limit) : 100;
      items.push(t('admin.aiAlertUsage', { pct: num(pct, language) }));
    }
  }
  return (
    <Card title={t('admin.alerts')}>
      {items.length === 0 ? (
        <Text tone="muted">{t('admin.noAlerts')}</Text>
      ) : (
        items.map((text) => <Banner key={text} kind="warning" text={text} />)
      )}
    </Card>
  );
}

/** The other admin screens; Moderation carries the waiting count (as of the snapshot). */
function Tools({ moderationOpen }: { moderationOpen: number }) {
  const { t } = useTranslation();
  return (
    <Card title={t('admin.tools')}>
      <ListGroup>
        {/* Typed routes list index routes as `/admin/…/index`; the addresses themselves have no `/index`. */}
        <ListRow
          label={t('admin.moderation')}
          icon={ShieldAlert}
          badge={moderationOpen}
          onPress={() => router.push('/admin/moderation' as Href)}
        />
        <ListRow label={t('admin.people')} icon={Users} onPress={() => router.push('/admin/people' as Href)} />
        <ListRow label={t('admin.auditTrail')} icon={History} onPress={() => router.push('/admin/audit')} />
        <ListRow label={t('admin.ai')} icon={Sparkles} onPress={() => router.push('/admin/ai')} />
        <ListRow label={t('admin.usage')} icon={Gauge} onPress={() => router.push('/admin/usage')} />
        <ListRow label={t('admin.demo')} icon={FlaskConical} onPress={() => router.push('/admin/demo' as Href)} />
        <ListRow
          label={t('admin.settings')}
          icon={SlidersHorizontal}
          onPress={() => router.push('/admin/settings' as Href)}
        />
      </ListGroup>
    </Card>
  );
}
