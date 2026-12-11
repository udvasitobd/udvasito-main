/**
 * SCR-P06 / SCR-P07 body: the version line (`legal.version`, Q-012) and the team's Markdown in the app language.
 * Used by /privacy, /terms and the welcome screen's sheets. Renders nothing until the legal files exist (Q-009).
 * The texts load on demand (contentDoc.ts): a skeleton shows meanwhile, and "Try again" if the network dropped.
 */
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { ErrorState, Markdown, SkeletonCard, Text, useLanguage } from '@/components';
import { content } from '@/content/generated';
import { legalId, legalReady, type LegalPage } from '@/lib/content';
import { formatCalendarDate } from '@/lib/dates';

import { useContentDoc, type ContentDocState } from './contentDoc';

/** True once the four legal files are in the build. */
export const LEGAL_READY = legalReady(content);

/** `page` null: nothing is loaded yet (a sheet that is closed). */
export function useLegalDoc(page: LegalPage | null): ContentDocState {
  const language = useLanguage();
  return useContentDoc(LEGAL_READY && page ? legalId(page, language) : null);
}

export function LegalDoc({ page, showTitle = true }: { page: LegalPage; showTitle?: boolean }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const { doc, failed, retry } = useLegalDoc(page);
  if (!LEGAL_READY) return null;
  if (failed) return <ErrorState small onRetry={retry} />;
  if (!doc) {
    return (
      <View aria-busy className="gap-s4">
        <SkeletonCard />
        <SkeletonCard />
      </View>
    );
  }
  const { version, effective } = doc.meta ?? {};
  return (
    <View className="gap-s4">
      {showTitle ? (
        <Text variant="title" accessibilityRole="header">
          {doc.title}
        </Text>
      ) : null}
      {version && effective ? (
        <Text variant="small" tone="muted">
          {t('legal.version', { version, date: formatCalendarDate(effective, language) })}
        </Text>
      ) : null}
      <Markdown doc={doc} hideTitle />
    </View>
  );
}
