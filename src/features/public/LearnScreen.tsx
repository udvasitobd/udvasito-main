/**
 * SCR-P03 · Learn and SCR-P04 · Dengue & platelets (Q-099): the team's pages from src/content in the app language, the
 * "not medical advice" line, and who reviewed the text. The dengue page leads to the platelet request and to becoming a
 * platelet donor (US-P05). Public; "not found" while `features.learnPages` is off.
 */
import { router } from 'expo-router';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Banner, Button, ErrorState, Markdown, Screen, SkeletonCard, Text, useLanguage } from '@/components';
import { Droplet, HandHeart } from '@/components/icons';
import { NotFound } from '@/components/NotFound';
import { useContentDoc } from '@/features/legal/contentDoc';
import { learnId, type LearnPage } from '@/lib/content';
import { formatCalendarDate } from '@/lib/dates';
import { useLearnPages } from '@/lib/learnPages';

export function LearnScreen({ page }: { page: LearnPage }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const shown = useLearnPages();
  const { doc, failed, retry } = useContentDoc(shown ? learnId(page, language) : null);
  if (shown === false) return <NotFound />;

  const dengue = page === 'dengue';
  const { reviewedBy, effective } = doc?.meta ?? {};
  return (
    // The page's own title is in the text, where a long one has room; the header would cut it on a phone.
    <Screen title={t('common.appName')} backHref={dengue ? '/learn' : '/'}>
      <Banner kind="info" text={t('common.notMedicalAdvice')} />
      {dengue ? (
        <View className="gap-s3">
          <Button
            icon={Droplet}
            label={t('learn.askPlatelets')}
            block
            onPress={() => router.push('/request/new?dengue=1')}
          />
          <Button
            variant="secondary"
            icon={HandHeart}
            label={t('learn.becomePlateletDonor')}
            block
            onPress={() => router.push('/donor/setup')}
          />
        </View>
      ) : null}
      {failed ? <ErrorState small onRetry={retry} /> : null}
      {doc ? (
        <Markdown doc={doc} />
      ) : failed ? null : (
        <View aria-busy className="gap-s4">
          <SkeletonCard />
          <SkeletonCard />
        </View>
      )}
      {reviewedBy && effective ? (
        <Text variant="small" tone="muted">
          {t('learn.reviewed', { name: reviewedBy, date: formatCalendarDate(effective, language) })}
        </Text>
      ) : null}
    </Screen>
  );
}
