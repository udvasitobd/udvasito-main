/**
 * SCR-P02 · Shared request · `/r/[slug]` (specs §3, Q-076, Q-077) — the anonymised request: group, component, bags,
 * the hospital (or only the thana), needed-by and status. **No names, no numbers.** The language comes from `?lang`
 * (applied at start-up, `src/lib/language.ts`). A merged request shows the one it joined (the server follows it).
 * With only `features.duplicateWarning` on, this is the card and status only. With `features.sharedLinks`:
 * **I can help** while the request is open and its group is known → `/help/<slug>` (signed in, the usual gates with
 * `?next=`), and **Report a problem** → `/report/<slug>`; the link preview is written by the Cloudflare Worker
 * (`worker/preview.ts`). The family's own link shows **Your request** (My request) instead of both.
 */
import { api } from '@convex/_generated/api';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Banner, Button, Screen, SkeletonCard } from '@/components';
import { ClipboardList, Flag, HandHeart } from '@/components/icons';
import { PublicRequestCard } from '@/features/public/PublicRequestCard';
import { useLiveQuery } from '@/lib/useLiveQuery';

export function SharedRequestScreen() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ slug: string }>();
  const view = useLiveQuery(api.requests.publicView, { slug: String(params.slug ?? '') });

  if (view === undefined) {
    return (
      <Screen title={t('publicRequest.title')} backHref="/">
        <SkeletonCard />
      </Screen>
    );
  }

  const closed = view.status === 'closed';
  // "Not sure": no donor can match until the family knows the group (`request.notSureNote`).
  const canHelp = !closed && view.bloodGroup !== 'not_sure';
  const slug = encodeURIComponent(view.slug);
  const own = view.ownRequestId;
  return (
    <Screen title={t('publicRequest.title')} backHref="/" practice={view.practice}>
      <View className="gap-s6">
        <PublicRequestCard facts={view} />
        {closed ? <Banner kind="info" text={t('publicRequest.closed')} /> : null}
        {view.sharedLinks && own ? (
          <Button
            label={t('home.myRequest')}
            icon={ClipboardList}
            variant="secondary"
            block
            onPress={() => router.push(`/request/${own}` as Href)}
          />
        ) : null}
        {view.sharedLinks && !own ? (
          <View className="gap-s2">
            {canHelp ? (
              <Button
                label={t('alert.canHelp')}
                icon={HandHeart}
                block
                onPress={() => router.push(`/help/${slug}` as Href)}
              />
            ) : null}
            <Button
              label={t('report.title')}
              icon={Flag}
              variant="ghost"
              block
              onPress={() => router.push(`/report/${slug}` as Href)}
            />
          </View>
        ) : null}
      </View>
    </Screen>
  );
}
