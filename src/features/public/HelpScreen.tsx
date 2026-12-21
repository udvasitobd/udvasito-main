/**
 * "I can help" from a shared link · `/help/<slug>` (SCR-P02 notes, F-1002, Q-077). Signed in — the gates send a
 * visitor through welcome, sign-in and onboarding first and back here with `?next=`. `responses.linkCheck` decides:
 * - their own request → My request (SCR-M03); the request alerted them already → its alert (SCR-D04);
 * - not a donor yet → donor setup with the request's group (`?group=`, never "Any" or "Not sure") and
 *   `?next=/help/<slug>`, so setup returns here;
 * - closed → the closed text; blocked → `errors.ERR_BLOCKED`;
 * - the donation rules say no now → the reason (`errors.ERR_NOT_ELIGIBLE`), the not-live banner with its fix, and
 *   **Share request** (they can still pass it on);
 * - else the request card and **I can help** → the accept sheet (self-check, call mode) → `responses.acceptFromLink`
 *   → the alert (SCR-D04), which shows the requester's number on a confirmed place.
 */
import { api } from '@convex/_generated/api';
import type { Id } from '@convex/_generated/dataModel';
import { BLOOD_GROUPS } from '@convex/rules/compatibility';
import { Redirect, useLocalSearchParams, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Banner, Button, Screen, SkeletonCard, useLanguage, useToast } from '@/components';
import { HandHeart, Share2 } from '@/components/icons';
import { LinkAcceptSheet } from '@/features/alerts/AnswerSheets';
import { NotLiveBanner } from '@/features/donor/DonorStatus';
import { PublicRequestCard } from '@/features/public/PublicRequestCard';
import { errorText } from '@/lib/errors';
import { requestLink, shareOrCopy } from '@/lib/share';
import { useLiveQuery } from '@/lib/useLiveQuery';

const isBloodGroup = (value: string | null): value is (typeof BLOOD_GROUPS)[number] =>
  BLOOD_GROUPS.some((group) => group === value);

/** Donor setup for someone who is not a donor yet, back to this page when done. */
export function donorSetupHref(slug: string, bloodGroup: string | null): Href {
  const next = encodeURIComponent(`/help/${encodeURIComponent(slug)}`);
  const group = isBloodGroup(bloodGroup) ? `group=${encodeURIComponent(bloodGroup)}&` : '';
  return `/donor/setup?${group}next=${next}` as Href;
}

export function HelpScreen() {
  const { t } = useTranslation();
  const language = useLanguage();
  const toast = useToast();
  const params = useLocalSearchParams<{ slug: string }>();
  const slug = String(params.slug ?? '');
  const check = useLiveQuery(api.responses.linkCheck, { slug });
  const [accepting, setAccepting] = useState(false);
  const [accepted, setAccepted] = useState<Id<'requests'> | null>(null);
  const back = `/r/${encodeURIComponent(slug)}` as Href;
  const here = `/help/${encodeURIComponent(slug)}`;

  // One redirect for "answered" and for the sheet's answer, which arrive together (the query follows the mutation).
  const alertOf = accepted ?? (check?.kind === 'answered' ? check.requestId : null);
  if (alertOf) return <Redirect href={`/alerts/${alertOf}` as Href} />;
  if (check?.kind === 'own') return <Redirect href={`/request/${check.requestId}` as Href} />;
  if (check?.kind === 'noDonor') return <Redirect href={donorSetupHref(slug, check.bloodGroup)} />;

  const share = async () => {
    if ((await shareOrCopy(requestLink(slug))) === 'copied') toast.show(t('common.copied'));
  };

  // Loading — or "answered", whose redirect is on its way.
  let body = <SkeletonCard />;
  if (check?.kind === 'closed') {
    body = <Banner kind="info" text={t('publicRequest.closed')} />;
  } else if (check?.kind === 'blocked') {
    body = <Banner kind="error" text={t('errors.ERR_BLOCKED')} />;
  } else if (check?.kind === 'notEligible') {
    const reason = { code: 'ERR_NOT_ELIGIBLE', key: 'errors.ERR_NOT_ELIGIBLE', params: check.params };
    body = (
      <View className="gap-s4">
        <Banner kind="warning" text={errorText(reason, t, language)} />
        <NotLiveBanner reasons={check.notLiveReasons} returnTo={here} />
        <Button label={t('request.share')} icon={Share2} variant="secondary" block onPress={() => void share()} />
      </View>
    );
  } else if (check?.kind === 'ready') {
    body = (
      <View className="gap-s6">
        <PublicRequestCard facts={check.facts} />
        <Button label={t('alert.canHelp')} icon={HandHeart} block onPress={() => setAccepting(true)} />
        {accepting ? (
          <LinkAcceptSheet
            open
            slug={slug}
            defaultCallMode={check.defaultCallMode}
            onClose={() => setAccepting(false)}
            onAccepted={setAccepted}
          />
        ) : null}
      </View>
    );
  }
  const practice = check?.kind === 'ready' ? check.facts.practice : false;
  return (
    <Screen title={t('alert.canHelp')} backHref={back} practice={practice}>
      {body}
    </Screen>
  );
}
