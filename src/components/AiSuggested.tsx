/**
 * CMP-AISuggestedField (specs §1.3): a field the AI filled carries a small sparkle + "AI suggested" until the person
 * edits it. Icon and words together (never colour alone); screen readers hear "AI suggested" before the field.
 */
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { colors } from '@/theme/tokens';

import { Sparkles } from './icons';
import { Text } from './Text';

export function AiSuggestedTag() {
  const { t } = useTranslation();
  return (
    <View
      accessibilityRole="text"
      accessibilityLabel={t('common.aiSuggested')}
      className="flex-row items-center gap-s1 self-start rounded-pill bg-info-bg px-s3 py-s1"
    >
      <Sparkles size={14} color={colors.status.info} aria-hidden />
      <Text variant="small" tone="info" aria-hidden>
        {t('common.aiSuggested')}
      </Text>
    </View>
  );
}

/** Wraps a form field; shows the tag above it while `suggested` is true. */
export function AiSuggested({ suggested, children }: { suggested: boolean; children: ReactNode }) {
  if (!suggested) return <>{children}</>;
  return (
    <View className="gap-s2">
      <AiSuggestedTag />
      {children}
    </View>
  );
}
