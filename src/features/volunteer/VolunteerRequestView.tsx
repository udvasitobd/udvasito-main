/**
 * SCR-V03 · the volunteer's request view (F-703, PRD §3.3): the request card with the family's contact card — their
 * number after **Reveal number** (`volunteers.openCase` 📞, audit-logged) — and the safety card; the claim bar
 * ("I'm on it" / "Release", who has it); the search progress with confirmed donors' first names only; the details;
 * **Find donors** with Ask and the opt-in reveal (F-705, `FindDonors.tsx`) while the request is open; **Report a problem**
 * about the family once the volunteer is on the case; **Possibly the same patient** with "Move its donors here and close
 * it" (F-707, Q-076, `requests.merge`) while the request is open; the hospital slip (Q-081, while `features.slips` is
 * on): its state, and the check (`SlipReview`) while it waits and this volunteer may do it. A closed request is
 * read-only.
 */
import { api } from '@convex/_generated/api';
import type { FunctionReturnType } from 'convex/server';
import { useMutation } from 'convex/react';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Banner, Button, Chip, ContactCard, Dialog, SafetyCard, Text, useLanguage, useToast } from '@/components';
import { Flag, HandHeart, Phone } from '@/components/icons';
import { timeAgoWords } from '@/features/alerts/words';
import { SlipReview } from '@/features/navigation/lazyScreens';
import { Details, Progress, RequestSummary } from '@/features/requests/MyRequestView';
import { unitsCoveredWords } from '@/features/requests/status';
import { errorMessage, errorText } from '@/lib/errors';

import { FindDonors } from './FindDonors';

export type VolunteerView = FunctionReturnType<typeof api.volunteers.getRequest>;

/** Runs a mutation with a busy state; a failure shows as a toast in the reader's language. `go` says if it worked. */
function useAction<A>(run: (args: A) => Promise<unknown>) {
  const { t } = useTranslation();
  const language = useLanguage();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const go = async (args: A): Promise<boolean> => {
    setBusy(true);
    try {
      await run(args);
      return true;
    } catch (error) {
      toast.show(errorText(errorMessage(error), t, language));
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, go };
}

/** The family's card: first name, and their number once the case is open (or why it is not shown). */
function RequesterCard({ view }: { view: VolunteerView }) {
  const { t } = useTranslation();
  const openCase = useAction(useMutation(api.volunteers.openCase));
  const { requester, request } = view;
  if (!requester) return null;
  const closed = request.status === 'closed';
  const reveal =
    closed || requester.paused ? undefined : (
      <Button
        label={t('volunteer.reveal')}
        icon={Phone}
        variant="secondary"
        loading={openCase.busy}
        onPress={() => void openCase.go({ requestId: request.requestId })}
        block
      />
    );
  return (
    <ContactCard
      name={requester.firstName ?? t('volunteerPost.family')}
      role={t('contact.role.requester')}
      phone={requester.phone}
      {...(requester.paused && !closed ? { note: t('request.revealsFrozen') } : {})}
      action={reveal}
    />
  );
}

/** "I'm on it" / "Release", and who has the request. */
function ClaimBar({ view }: { view: VolunteerView }) {
  const { t } = useTranslation();
  const claim = useAction(useMutation(api.volunteers.claim));
  const unclaim = useAction(useMutation(api.volunteers.unclaim));
  const { request } = view;
  const closed = request.status === 'closed';
  const who =
    view.claim.state === 'none'
      ? { label: t('volunteer.unclaimed'), tone: 'warning' as const }
      : {
          label: t('volunteer.claimedBy', { name: view.claim.firstName ?? '' }),
          tone: view.claim.state === 'mine' ? ('success' as const) : ('info' as const),
        };
  return (
    <View className="gap-s3 rounded-md border border-line bg-app p-s4">
      <View className="flex-row flex-wrap items-center gap-s2">
        <Chip label={who.label} tone={who.tone} icon={HandHeart} />
      </View>
      {view.canClaim ? (
        <Button
          label={t('volunteer.claim')}
          icon={HandHeart}
          loading={claim.busy}
          onPress={() => void claim.go({ requestId: request.requestId })}
          block
        />
      ) : null}
      {!closed && view.claim.state === 'mine' ? (
        <Button
          label={t('volunteer.unclaim')}
          variant="ghost"
          loading={unclaim.busy}
          onPress={() => void unclaim.go({ requestId: request.requestId })}
          block
        />
      ) : null}
    </View>
  );
}

/** Confirmed donors by first name only — never their numbers (SCR-V03 item 3). */
function ConfirmedDonors({ view }: { view: VolunteerView }) {
  const { t } = useTranslation();
  if (view.confirmedDonors.length === 0) return null;
  return (
    <View className="gap-s2">
      <Text variant="bodyStrong">{t('volunteer.confirmedDonors')}</Text>
      <View className="flex-row flex-wrap gap-s2">
        {view.confirmedDonors.map((donor, index) => (
          <Chip key={`${donor.firstName}-${index}`} label={donor.firstName} tone="success" />
        ))}
      </View>
    </View>
  );
}

type Duplicate = VolunteerView['duplicates'][number];

/**
 * SCR-V03 "Merge" (F-707, Q-076): open requests on the board that are probably the same patient — posted, family,
 * patient, ward and bags, so the volunteer can tell — and "Move its donors here and close it" after a confirmation.
 */
function Duplicates({ view, now }: { view: VolunteerView; now: number }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const toast = useToast();
  const merge = useAction(useMutation(api.requests.merge));
  const [asking, setAsking] = useState<Duplicate | null>(null);
  if (view.duplicates.length === 0) return null;
  const confirm = async (duplicate: Duplicate) => {
    const done = await merge.go({ fromId: duplicate.requestId, intoId: view.request.requestId });
    setAsking(null);
    if (done) toast.show(t('volunteer.merged'));
  };
  return (
    <View className="gap-s3">
      <Text variant="heading" accessibilityRole="header">
        {t('volunteer.duplicates')}
      </Text>
      {view.duplicates.map((duplicate) => {
        const who = [duplicate.familyFirstName, duplicate.patientName, duplicate.ward].filter(Boolean).join(' · ');
        return (
          <View key={duplicate.requestId} className="gap-s3 rounded-md border border-line bg-app p-s4">
            <View className="gap-s1">
              <Text variant="bodyStrong">
                {t('volunteer.postedAt', { time: timeAgoWords(duplicate.createdAt, now, language, t) })}
              </Text>
              {who ? <Text>{who}</Text> : null}
              <Text tone="muted">
                {unitsCoveredWords(duplicate.unitsConfirmed, duplicate.unitsNeeded, language, t)}
              </Text>
            </View>
            <Button label={t('volunteer.mergeHere')} variant="secondary" onPress={() => setAsking(duplicate)} block />
          </View>
        );
      })}
      <Dialog
        open={asking !== null}
        onClose={() => setAsking(null)}
        title={t('volunteer.mergeTitle')}
        footer={
          <View className="gap-s2">
            <Button
              label={t('volunteer.mergeConfirm')}
              loading={merge.busy}
              onPress={() => (asking ? void confirm(asking) : undefined)}
              block
            />
            <Button label={t('common.cancel')} variant="ghost" onPress={() => setAsking(null)} block />
          </View>
        }
      >
        <Text>{t('volunteer.mergeBody')}</Text>
      </Dialog>
    </View>
  );
}

/** SCR-V03 item 5: the slip's state; while it waits, the check — never on the volunteer's own request. */
function Slip({ view }: { view: VolunteerView }) {
  const { t } = useTranslation();
  const { slip } = view;
  if (!slip) return null;
  return (
    <View className="gap-s3">
      <Text variant="heading" accessibilityRole="header">
        {t('slips.title')}
      </Text>
      {slip.status === 'approved' ? <Banner kind="success" text={t('alert.verified')} /> : null}
      {slip.status === 'rejected' ? (
        <Banner kind="warning" text={t('slips.rejected', { reason: slip.reason ?? '' })} />
      ) : null}
      {slip.status === 'pending' && !slip.canReview ? <Banner kind="info" text={t('admin.slips.pendingChip')} /> : null}
      {slip.canReview ? <SlipReview key={view.request.requestId} requestId={view.request.requestId} /> : null}
    </View>
  );
}

export function VolunteerRequestView({
  view,
  now,
  onReport,
}: {
  view: VolunteerView;
  now: number;
  /** Opens the report sheet about the family (SCR-C01). */
  onReport?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <View className="gap-s6">
      <RequestSummary request={view.request} now={now} />
      <SafetyCard />
      <RequesterCard view={view} />
      <ClaimBar view={view} />
      <View className="gap-s4">
        <Progress view={view} />
        <ConfirmedDonors view={view} />
      </View>
      {view.request.status !== 'closed' ? <Duplicates view={view} now={now} /> : null}
      {view.request.status !== 'closed' ? <FindDonors view={view} now={now} /> : null}
      <Slip view={view} />
      <Details request={view.request} />
      {onReport && view.canReport ? (
        <Button label={t('report.title')} icon={Flag} variant="ghost" onPress={onReport} block />
      ) : null}
    </View>
  );
}
