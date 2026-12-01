/**
 * "Report a problem" on a shared link · `/report/<slug>` (SCR-P02 → SCR-C01, F-1002, Q-077): the request (no names, no
 * numbers) and the report form (`ReportSheet`'s), filed about the person who posted it by `reports.createForLink`.
 * Signed in (the usual gates with `?next=`). The thanks returns to the shared request; an unknown link — or
 * `features.sharedLinks` off — is "not found"; the viewer's own request opens My request (nobody reports their own).
 */
import { api } from '@convex/_generated/api';
import { useMutation } from 'convex/react';
import { Redirect, router, useLocalSearchParams, type Href } from 'expo-router';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Button, Screen, SkeletonCard } from '@/components';
import { NotFound } from '@/components/NotFound';
import { PublicRequestCard } from '@/features/public/PublicRequestCard';
import { useReportForm } from '@/features/safety/ReportSheet';
import { useLiveQuery } from '@/lib/useLiveQuery';

export function ReportLinkScreen() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ slug: string }>();
  const slug = String(params.slug ?? '');
  const view = useLiveQuery(api.requests.publicView, { slug });
  const create = useMutation(api.reports.createForLink);
  const back = `/r/${encodeURIComponent(slug)}` as Href;
  const form = useReportForm(
    (input) => create({ slug, ...input }),
    () => router.replace(back),
  );

  if (view === undefined) {
    return (
      <Screen title={t('report.title')} backHref={back}>
        <SkeletonCard />
      </Screen>
    );
  }
  if (!view.sharedLinks) return <NotFound />;
  if (view.ownRequestId) return <Redirect href={`/request/${view.ownRequestId}` as Href} />;
  return (
    <Screen
      title={t('report.title')}
      backHref={back}
      practice={view.practice}
      footer={
        <View className="gap-s2">
          <Button label={t('report.send')} block loading={form.busy} onPress={form.send} />
          <Button label={t('common.cancel')} variant="ghost" block onPress={() => router.replace(back)} />
        </View>
      }
    >
      <View className="gap-s6">
        <PublicRequestCard facts={view} />
        {form.fields}
      </View>
    </Screen>
  );
}
