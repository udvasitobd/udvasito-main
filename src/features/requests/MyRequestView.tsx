/**
 * The body of SCR-M03 (specs §4): status chips, the units bar, **Help is on the way** with a contact card per
 * confirmed donor (CMP-SafetyCard first), after S-13 without a "yes" the on-duty volunteers (V09) or else the
 * helpline, the search timeline with counts,
 * the **No donors yet** panel (F-504) and the collapsible details. Each confirmed donor has a "Donor not responding"
 * link; a donor marked so stays listed, with their number, in case they call. Pure: the route
 * (`app/(app)/request/[id]/index.tsx`) loads the data and owns the actions.
 */
import type { api } from '@convex/_generated/api';
import type { FunctionReturnType } from 'convex/server';
import { router } from 'expo-router';
import { lazy, Suspense, useState, type ReactNode } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import {
  Banner,
  Button,
  Chip,
  ContactCard,
  CountdownChip,
  HelplineButton,
  SafetyCard,
  StatusTimeline,
  Text,
  UnitsBar,
  useLanguage,
} from '@/components';
import { BadgeCheck, ChevronDown, ChevronUp, Droplet, Flag, MapPin, Phone, Share2, TriangleAlert } from '@/components/icons';
import { telUrl } from '@/features/alerts/links';
import { componentWords, deadlineWords, distanceWords, groupWords } from '@/features/alerts/words';
import { useAppConfig } from '@/lib/appConfig';
import { toBanglaDigits } from '@/lib/dates';
import { colors } from '@/theme/tokens';

import { statusChip, timelineStates } from './status';
import { VolunteerPostNote } from './VolunteerPostNote';

export type OwnerView = FunctionReturnType<typeof api.requests.getForOwner>;
export type OwnerDonor = OwnerView['confirmedDonors'][number];
/** Someone the family can report from this screen: a confirmed donor or a volunteer shown to them. */
export type ReportTarget = Pick<OwnerDonor, 'profileId' | 'firstName'>;
/** The request card's facts (`_lib/requestFacts.ts` requestBasics) — the same on SCR-M03 and SCR-V03. */
export type RequestFacts = OwnerView['request'];
export type ProgressView = Pick<OwnerView, 'request' | 'progress' | 'wave' | 'waveCount' | 'nextWaveAt'>;

function HelpComing({
  view,
  onNotResponding,
  onReport,
}: {
  view: OwnerView;
  onNotResponding?: (donor: OwnerDonor) => void;
  onReport?: (person: ReportTarget) => void;
}) {
  const { t } = useTranslation();
  const language = useLanguage();
  if (view.confirmedDonors.length === 0) return null;
  return (
    <View className="gap-s3">
      <Text variant="heading" accessibilityRole="header">
        {t('request.helpComing')}
      </Text>
      {view.revealsFrozen ? (
        <Banner kind="warning" text={t('request.revealsFrozen')} />
      ) : (
        <>
          {view.confirmedDonors.some((d) => d.phone) ? <SafetyCard /> : null}
          {view.confirmedDonors.map((donor) => {
            const where = [
              donor.group === 'unknown' ? null : groupWords(donor.group, t),
              donor.area[language],
              donor.km !== null ? distanceWords(donor.km, language, t) : null,
            ]
              .filter(Boolean)
              .join(' · ');
            const willCall = !donor.phone && donor.callMode === 'donor_calls';
            return (
              <View key={donor.responseId} className="gap-s1">
                <ContactCard
                  name={donor.firstName}
                  role={t('contact.role.donor')}
                  where={where}
                  phone={donor.phone}
                  {...(willCall ? { note: t('contact.donorWillCall', { name: donor.firstName }) } : {})}
                />
                {donor.notResponding ? (
                  <Text variant="small" tone="muted" className="px-s1">
                    {t('request.donorNotResponding')}
                  </Text>
                ) : null}
                <View className="flex-row flex-wrap items-center gap-s2">
                  {!donor.notResponding && onNotResponding && view.request.status !== 'closed' ? (
                    <Button
                      label={t('request.donorNotResponding')}
                      accessibilityLabel={`${donor.firstName}, ${t('request.donorNotResponding')}`}
                      variant="ghost"
                      size="sm"
                      onPress={() => onNotResponding(donor)}
                    />
                  ) : null}
                  {onReport ? (
                    <Button
                      label={t('report.title')}
                      accessibilityLabel={`${donor.firstName}, ${t('report.title')}`}
                      icon={Flag}
                      variant="ghost"
                      size="sm"
                      onPress={() => onReport(donor)}
                    />
                  ) : null}
                </View>
              </View>
            );
          })}
        </>
      )}
    </View>
  );
}

/**
 * SCR-M03 item 4 (V09). No donor said yes within S-13 → up to S-14 on-duty volunteers, first name and number; until
 * then "A volunteer's number will appear in 0:21" while one is on duty. Nobody on duty → the helpline, its number
 * fetched on tap (D-R3); while the "no donors yet" panel is up, the helpline lives in that panel instead.
 */
function VolunteerHelp({ view, onReport }: { view: OwnerView; onReport?: (person: ReportTarget) => void }) {
  const { t } = useTranslation();
  if (view.volunteers.length > 0) {
    return (
      <View className="gap-s3">
        <Text variant="heading" accessibilityRole="header">
          {t('request.volunteerTitle')}
        </Text>
        {view.volunteers.map((volunteer) => (
          <View key={volunteer.profileId} className="gap-s1">
            <ContactCard name={volunteer.firstName} role={t('contact.role.volunteer')} phone={volunteer.phone} />
            {onReport ? (
              <View className="flex-row">
                <Button
                  label={t('report.title')}
                  accessibilityLabel={`${volunteer.firstName}, ${t('report.title')}`}
                  icon={Flag}
                  variant="ghost"
                  size="sm"
                  onPress={() => onReport(volunteer)}
                />
              </View>
            ) : null}
          </View>
        ))}
      </View>
    );
  }
  if (view.volunteerAt !== null) return <CountdownChip until={view.volunteerAt} labelKey="request.volunteerIn" />;
  if (!view.fallbackShown || view.noDonors.show) return null;
  return <HelplineButton labelKey="request.fallbackTitle" variant="primary" />;
}

type BloodBank = OwnerView['noDonors']['bloodBanks'][number];

function BloodBankRow({ bank }: { bank: BloodBank }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const name = bank.name[language] || bank.name.en;
  return (
    <View className="flex-row items-center gap-s3 rounded-md border border-line bg-app p-s3">
      <View className="flex-1 gap-s1">
        <Text variant="bodyStrong">{name}</Text>
        <Text variant="small" tone="muted">
          {[bank.phone, distanceWords(bank.km, language, t)].join(' · ')}
        </Text>
      </View>
      <Button
        label={t('common.call')}
        accessibilityLabel={`${name}, ${t('common.call')}`}
        icon={Phone}
        variant="secondary"
        size="sm"
        onPress={() => void Linking.openURL(telUrl(bank.phone))}
      />
    </View>
  );
}

function Step({ n, text, children }: { n: number; text: string; children: ReactNode }) {
  const language = useLanguage();
  const number = language === 'bn' ? toBanglaDigits(String(n)) : String(n);
  return (
    <View className="gap-s2">
      <View className="flex-row items-start gap-s3">
        <View className="h-7 w-7 items-center justify-center rounded-pill bg-surface" aria-hidden>
          <Text variant="bodyStrong">{number}</Text>
        </View>
        <Text variant="bodyStrong" className="flex-1 pt-0.5">
          {text}
        </Text>
      </View>
      <View className="gap-s2">{children}</View>
    </View>
  );
}

/**
 * SCR-M03 item 6 (F-504): no donor matched at publish, so the requester hears it at once, with what else to try.
 * Each step appears only when it can be done, numbered in order: the helpline once a number is set, "Share your
 * request" (SCR-M05) while `features.sharedLinks` is on and the owner can act (`onShare`), blood banks when the
 * district has any — no dead advice (§1.9).
 */
function NoDonors({ view, onShare }: { view: OwnerView; onShare?: () => void }) {
  const { t } = useTranslation();
  const config = useAppConfig();
  if (!view.noDonors.show) return null;
  const helpline = Boolean(config?.helplineAvailable);
  const banks = view.noDonors.bloodBanks;
  const anything = helpline || Boolean(onShare) || banks.length > 0;
  const shareStep = helpline ? 2 : 1;
  const banksStep = shareStep + (onShare ? 1 : 0);
  return (
    <View className="gap-s4">
      <Banner
        kind="warning"
        title={anything ? t('request.noDonors.title') : undefined}
        text={anything ? t('request.noDonors.body') : t('request.noDonors.title')}
      />
      {helpline ? (
        <Step n={1} text={t('request.noDonors.step1')}>
          <HelplineButton labelKey="request.fallbackTitle" variant="primary" />
        </Step>
      ) : null}
      {onShare ? (
        <Step n={shareStep} text={t('request.noDonors.step2')}>
          <Button label={t('request.share')} icon={Share2} variant="secondary" onPress={onShare} block />
        </Step>
      ) : null}
      {banks.length > 0 ? (
        <Step n={banksStep} text={t('request.noDonors.step3')}>
          {banks.map((bank) => (
            <BloodBankRow key={bank.hospitalId} bank={bank} />
          ))}
        </Step>
      ) : null}
    </View>
  );
}

/** The search timeline with counts and waves (SCR-M03 item 5; SCR-V03 item 3). */
export function Progress({ view }: { view: ProgressView }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const digits = (value: number) => (language === 'bn' ? toBanglaDigits(String(value)) : String(value));
  const states = timelineStates(view.request);
  const counts =
    view.progress.notified > 0
      ? t('request.progress', {
          notified: digits(view.progress.notified),
          opened: digits(view.progress.opened),
          accepted: digits(view.progress.accepted),
        })
      : null;
  // Waves (PRD §5.4): "Search 2 of 3", the final one searches a wider area; the next one comes after S-09.
  const searching = view.request.status === 'live' && view.wave > 0;
  const finalWave = searching && view.wave >= view.waveCount;
  const nextWaveAt = searching && !finalWave ? view.nextWaveAt : null;
  return (
    <View className="gap-s4 rounded-md border border-line bg-app p-s4">
      <StatusTimeline
        steps={[
          { key: 'searching', label: t('requestStatus.live'), detail: counts, state: states.searching },
          { key: 'covered', label: t('requestStatus.covered'), state: states.covered },
          { key: 'closed', label: t('requestStatus.closed'), state: states.closed },
        ]}
      />
      {searching ? (
        <View className="gap-s2">
          <Text variant="bodyStrong">
            {t('request.wave', { n: digits(Math.min(view.wave, view.waveCount)), total: digits(view.waveCount) })}
          </Text>
          {finalWave ? <Text tone="muted">{t('request.waveWider')}</Text> : null}
          {nextWaveAt !== null ? <CountdownChip until={nextWaveAt} labelKey="request.nextWaveIn" /> : null}
        </View>
      ) : null}
    </View>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <View className="gap-s1">
      <Text variant="small" tone="muted">
        {label}
      </Text>
      <Text variant="bodyStrong">{value}</Text>
    </View>
  );
}

/** Patient name, ward and note, collapsed (SCR-M03 item 8; SCR-V03 item 1). */
export function Details({ request }: { request: RequestFacts }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const Chevron = open ? ChevronUp : ChevronDown;
  if (!request.patientName && !request.ward && !request.note) return null;
  return (
    <View className="rounded-md border border-line bg-app">
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((value) => !value)}
        className="min-h-touch flex-row items-center gap-s3 px-s4 py-s3 active:bg-surface web:hover:bg-surface"
      >
        <Text variant="bodyStrong" className="flex-1">
          {t('request.details')}
        </Text>
        <Chevron size={20} color={colors.text.muted} aria-hidden />
      </Pressable>
      {open ? (
        <View className="gap-s4 border-t border-line p-s4">
          {request.patientName ? <Detail label={t('request.patientName')} value={request.patientName} /> : null}
          {request.ward ? <Detail label={t('request.ward')} value={request.ward} /> : null}
          {request.note ? <Detail label={t('request.note')} value={request.note} /> : null}
        </View>
      ) : null}
    </View>
  );
}

/**
 * A request a volunteer merged into another (Q-076): "Open that request" — the family's own request by id, another
 * family's by its anonymised public link.
 */
function OpenMerged({ to }: { to: NonNullable<OwnerView['mergedInto']> }) {
  const { t } = useTranslation();
  const open = () => {
    if (to.requestId) router.push({ pathname: '/request/[id]', params: { id: to.requestId } });
    else if (to.slug) router.push({ pathname: '/r/[slug]', params: { slug: to.slug } });
  };
  return <Button label={t('request.openMerged')} variant="secondary" onPress={open} block />;
}

/**
 * The hospital slip panel (F-209, US-R13, Q-081) is its own web chunk, fetched only for a request with a slip to add
 * or one waiting for a check, so the start-up shell stays inside the specs §7.1 budget. A chunk that fails to load
 * (offline, when a photo couldn't be sent anyway) shows nothing, and the next draw asks for it again.
 */
let SlipPanel = slipChunk();
function slipChunk() {
  return lazy(() =>
    import('@/features/slips/SlipPanel').then(
      (m) => ({ default: m.SlipPanel }),
      () => {
        SlipPanel = slipChunk();
        return { default: () => null };
      },
    ),
  );
}

export function MyRequestView({
  view,
  now,
  onNotResponding,
  onReport,
  onShare,
  onMap,
}: {
  view: OwnerView;
  now: number;
  /** Opens the route's "Donor not responding" confirmation. */
  onNotResponding?: (donor: OwnerDonor) => void;
  /** Opens the report sheet about that donor or volunteer (SCR-C01). */
  onReport?: (person: ReportTarget) => void;
  /** Opens "Share your request" (SCR-M05) — only while the request is open and `features.sharedLinks` is on. */
  onShare?: () => void;
  /** Opens "Donors near you" (SCR-M11) — only while the request is open and `features.mapView` is on. */
  onMap?: () => void;
}) {
  const { t } = useTranslation();
  const { request } = view;
  return (
    <View className="gap-s6">
      <RequestSummary request={request} now={now} />
      {view.mergedInto ? <OpenMerged to={view.mergedInto} /> : null}
      <HelpComing view={view} {...(onNotResponding ? { onNotResponding } : {})} {...(onReport ? { onReport } : {})} />
      <VolunteerHelp view={view} {...(onReport ? { onReport } : {})} />
      <Progress view={view} />
      {onMap ? <Button label={t('request.map')} icon={MapPin} variant="secondary" onPress={onMap} block /> : null}
      <NoDonors view={view} {...(onShare ? { onShare } : {})} />
      {view.slip ? (
        <Suspense fallback={null}>
          <SlipPanel view={view} />
        </Suspense>
      ) : null}
      <Details request={request} />
    </View>
  );
}

/**
 * The top of the request card: group, component, dengue, status and badge chips, the place, the deadline, the units
 * bar and how it was closed (SCR-M03 items 1–2; SCR-V03 item 1).
 */
export function RequestSummary({ request, now }: { request: RequestFacts; now: number }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const closed = request.status === 'closed';
  const covered = request.status === 'covered';
  const status = statusChip(request, t);
  const place = request.place[language] || request.area[language];
  return (
    <>
      <View className="gap-s3">
        <View className="flex-row flex-wrap items-center gap-s2">
          <Chip label={groupWords(request.bloodGroup, t)} tone="brand" />
          <Chip label={componentWords(request.component, t)} />
          {request.isDengue ? <Chip label={t('request.dengue')} tone="warning" icon={Droplet} /> : null}
          <Chip label={status.label} tone={status.tone} />
          {request.verified ? <Chip label={t('alert.verified')} tone="success" icon={BadgeCheck} /> : null}
          {request.phoneVerified ? null : <Chip label={t('alert.unverified')} tone="warning" icon={TriangleAlert} />}
        </View>
        {request.volunteerPosted ? <VolunteerPostNote /> : null}
        <View className="gap-s1">
          <Text variant="heading">{place}</Text>
          {request.place[language] && request.area[language] !== place ? (
            <Text tone="muted">{request.area[language]}</Text>
          ) : null}
          {closed ? null : <Text variant="bodyStrong">{deadlineWords(request.neededBy, now, language, t)}</Text>}
        </View>
        <UnitsBar confirmed={request.unitsConfirmed} needed={request.unitsNeeded} />
      </View>

      {closed && request.closeReason === 'fulfilled' ? (
        <Banner kind="success" text={t('request.closed.fulfilled')} />
      ) : null}
      {closed && request.closeReason === 'not_needed' ? (
        <Banner kind="info" title={t('requestStatus.closed')} text={t('request.notNeeded')} />
      ) : null}
      {closed && request.closeReason === 'merged' ? <Banner kind="info" text={t('request.closed.merged')} /> : null}
      {closed &&
      request.closeReason !== 'fulfilled' &&
      request.closeReason !== 'not_needed' &&
      request.closeReason !== 'merged' ? (
        <Banner kind="info" text={t('requestStatus.closed')} />
      ) : null}
      {covered ? <Banner kind="success" text={t('requestStatus.covered')} /> : null}
    </>
  );
}
