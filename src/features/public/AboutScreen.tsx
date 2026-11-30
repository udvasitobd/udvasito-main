/**
 * SCR-P05 · About (Q-072): the mission, the seven Responsible-AI commitments (PRD §6.4, word for word), the team by
 * role, data credits, the medical reviewer (once named in `settings.medicalReviewer`), the open-source code and the
 * contact address. A public page, loaded on demand.
 */
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen, Text, useLanguage } from '@/components';
import { TextLink } from '@/components/TextLink';
import { useAppConfig } from '@/lib/appConfig';
import { toBanglaDigits } from '@/lib/dates';
import { SOURCE_CODE_URL } from '@/lib/links';

const COMMITMENTS = [
  'about.ai1',
  'about.ai2',
  'about.ai3',
  'about.ai4',
  'about.ai5',
  'about.ai6',
  'about.ai7',
] as const;
const ROLES = ['about.role1', 'about.role2', 'about.role3', 'about.role4', 'about.role5'] as const;
const CREDITS = ['about.dataPlaces', 'about.dataHospitals', 'about.dataFonts'] as const;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View className="gap-s2">
      <Text variant="heading">{title}</Text>
      {children}
    </View>
  );
}

export function AboutScreen() {
  const { t } = useTranslation();
  const language = useLanguage();
  const config = useAppConfig();
  const digits = (n: number) => (language === 'bn' ? toBanglaDigits(String(n)) : String(n));

  return (
    <Screen title={t('more.about')} backHref="/">
      <Section title={t('about.missionTitle')}>
        <Text>{t('about.mission')}</Text>
      </Section>

      <Section title={t('about.aiTitle')}>
        <View role="list" className="gap-s3">
          {COMMITMENTS.map((key, index) => (
            <View key={key} role="listitem" className="flex-row gap-s3">
              <View className="h-8 w-8 items-center justify-center rounded-pill bg-brand-primarySoft">
                <Text variant="bodyStrong" tone="brand" aria-hidden>
                  {digits(index + 1)}
                </Text>
              </View>
              <Text className="flex-1">{t(key)}</Text>
            </View>
          ))}
        </View>
      </Section>

      <Section title={t('about.teamTitle')}>
        <Text>{t('about.team')}</Text>
        <View role="list" className="gap-s1">
          {ROLES.map((key) => (
            <View key={key} role="listitem" className="flex-row items-center gap-s3">
              <View className="h-2 w-2 rounded-pill bg-brand-primary" aria-hidden />
              <Text className="flex-1">{t(key)}</Text>
            </View>
          ))}
        </View>
      </Section>

      <Section title={t('about.dataTitle')}>
        {CREDITS.map((key) => (
          <Text key={key}>{t(key)}</Text>
        ))}
      </Section>

      {config?.medicalReviewerName ? (
        <Section title={t('about.reviewerTitle')}>
          <Text>{t('about.reviewer', { name: config.medicalReviewerName })}</Text>
        </Section>
      ) : null}

      <Section title={t('about.codeTitle')}>
        <Text>{t('about.code')}</Text>
        <View className="flex-row">
          <TextLink href={SOURCE_CODE_URL}>{t('about.codeLink')}</TextLink>
        </View>
      </Section>

      {config ? (
        <Section title={t('about.contactTitle')}>
          <View className="flex-row">
            <TextLink href={`mailto:${config.contactEmail}`}>{config.contactEmail}</TextLink>
          </View>
        </Section>
      ) : null}

      <Text variant="small" tone="muted" className="pb-s4">
        {t('common.notBloodBank')}
      </Text>
    </Screen>
  );
}
