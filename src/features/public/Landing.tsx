/**
 * SCR-P01 · Landing (web, signed out) — specs §3 SCR-P01, Q-072: header (logo, language, "Download app", "Sign in"),
 * hero with **Need blood** and **Become a donor** (the gates take a visitor through consent and sign-in), how it
 * works in four steps, three of the Responsible-AI commitments, and the footer. Nothing here waits for the server:
 * the contact link joins when the app settings arrive. The live numbers (`ImpactNumbers`, Q-079) and their code load
 * after the page shows, only with `features.impactNumbers`; the dengue strip with `features.learnPages` (Q-099).
 */
import { router } from 'expo-router';
import { lazy, Suspense } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, LanguageToggle, LogoMark, OfflineBanner, Text, UpdateBanner, useLanguage } from '@/components';
import {
  BellRing,
  Check,
  Download,
  Droplet,
  HeartHandshake,
  Send,
  ShieldCheck,
  type LucideIcon,
} from '@/components/icons';
import { DonateIcon, NeedBloodIcon } from '@/components/ownIcons';
import { SkipLink, useMainArea } from '@/components/SkipLink';
import { TextLink } from '@/components/TextLink';
import { LEGAL_READY } from '@/features/legal/LegalDoc';
import { useAppConfig } from '@/lib/appConfig';
import { cn } from '@/lib/cn';
import { toBanglaDigits } from '@/lib/dates';
import { useLearnPages } from '@/lib/learnPages';
import { breakpoints, colors } from '@/theme/tokens';

const STEPS: { key: 'landing.how1' | 'landing.how2' | 'landing.how3' | 'landing.how4'; icon: LucideIcon }[] = [
  { key: 'landing.how1', icon: Send },
  { key: 'landing.how2', icon: BellRing },
  { key: 'landing.how3', icon: HeartHandshake },
  { key: 'landing.how4', icon: ShieldCheck },
];

/**
 * Its own web chunk, fetched only while the switch is on, so the start-up shell stays inside the specs §7.1 budget. A
 * chunk that fails to load (offline) means no block — never an error on the landing page — and the page asks for it
 * again the next time it draws.
 */
let ImpactNumbers = impactChunk();
function impactChunk() {
  return lazy(() =>
    import('@/features/public/ImpactNumbers').then(
      (m) => ({ default: m.ImpactNumbers }),
      () => {
        ImpactNumbers = impactChunk();
        return { default: () => null };
      },
    ),
  );
}

/** PRD §6.4 commitments 1, 2 and 6; all seven are on About. */
const AI_POINTS = ['about.ai1', 'about.ai2', 'about.ai6'] as const;

export function Landing() {
  const { t } = useTranslation();
  const language = useLanguage();
  const config = useAppConfig();
  const learn = useLearnPages();
  const main = useMainArea();
  const { width } = useWindowDimensions();
  const pad = width >= breakpoints.md ? 'px-s6' : 'px-s4';
  const large = width >= breakpoints.md;
  // One step per row on phones, two on tablets, all four from 1024 px.
  const stepBasis = width >= breakpoints.lg ? '20%' : width >= breakpoints.md ? '40%' : '100%';
  const digits = (n: number) => (language === 'bn' ? toBanglaDigits(String(n)) : String(n));
  const inner = cn('w-full max-w-wide self-center', pad);

  return (
    <SafeAreaView edges={['top', 'left', 'right']} className="flex-1 bg-app">
      <SkipLink main={main} />
      <OfflineBanner />
      <UpdateBanner />
      <ScrollView className="flex-1 bg-app" contentContainerClassName="grow">
        <View role="banner" className="border-b border-line bg-app">
          <View className={cn(inner, 'flex-row flex-wrap items-center justify-between gap-s2 py-s2')}>
            <View className="min-h-touch flex-row items-center gap-s2">
              <LogoMark />
              <Text variant="heading" tone="brand" role="none">
                {t('common.appName')}
              </Text>
            </View>
            <View className="ml-auto">
              <LanguageToggle />
            </View>
            {/* On a phone the two buttons are the second line; `shrink` wraps them when even that is too narrow. */}
            <View className={cn('shrink flex-row flex-wrap items-center justify-end gap-s2', !large && 'ml-auto')}>
              <Button
                variant="ghost"
                size="sm"
                icon={Download}
                label={t('landing.downloadApp')}
                onPress={() => router.push('/download')}
              />
              <Button variant="secondary" size="sm" label={t('signin.title')} onPress={() => router.push('/sign-in')} />
            </View>
          </View>
        </View>

        <View {...main} className="grow web:outline-none">
          <View className="bg-brand-primarySoft">
            <View className={cn(inner, 'items-center gap-s4', large ? 'py-s12' : 'py-s8')}>
              <LogoMark size={large ? 80 : 64} />
              <Text
                variant="display"
                className="max-w-content text-center"
                style={large ? { fontSize: 40, lineHeight: language === 'bn' ? 56 : 48 } : undefined}
              >
                {t('landing.hero')}
              </Text>
              <Text tone="muted" className="max-w-content text-center">
                {t('landing.sub')}
              </Text>
              <View className={cn('w-full max-w-content gap-s3 pt-s2', large && 'flex-row justify-center')}>
                <Button
                  icon={NeedBloodIcon}
                  label={t('landing.needBlood')}
                  block={!large}
                  className={large ? 'min-w-[220px]' : undefined}
                  onPress={() => router.push('/request/new')}
                />
                <Button
                  variant="secondary"
                  icon={DonateIcon}
                  label={t('donor.intro.cta')}
                  block={!large}
                  className={large ? 'min-h-btn-primary min-w-[220px]' : 'min-h-btn-primary'}
                  onPress={() => router.push('/donor/setup')}
                />
              </View>
            </View>
          </View>

          <View className={cn(inner, 'gap-s4 py-s8')}>
            <Text variant="title" aria-level={2} className={large ? 'text-center' : undefined}>
              {t('landing.howTitle')}
            </Text>
            <View role="list" className="flex-row flex-wrap gap-s4">
              {STEPS.map((step, index) => (
                <View
                  key={step.key}
                  role="listitem"
                  className="gap-s3 rounded-md border border-line bg-app p-s4"
                  style={{ flexBasis: stepBasis, flexGrow: 1 }}
                >
                  <View className="flex-row items-center gap-s3">
                    <View className="h-12 w-12 items-center justify-center rounded-pill bg-brand-primarySoft">
                      <step.icon size={24} color={colors.brand.primary} aria-hidden />
                    </View>
                    <Text variant="title" tone="brand" role="none" aria-hidden>
                      {digits(index + 1)}
                    </Text>
                  </View>
                  <Text variant="bodyStrong">{t(step.key)}</Text>
                </View>
              ))}
            </View>
          </View>

          {config?.features.impactNumbers ? (
            <Suspense fallback={null}>
              <ImpactNumbers className={cn(inner, 'pb-s8')} large={large} />
            </Suspense>
          ) : null}

          {learn ? (
            <View className={cn(inner, 'pb-s8')}>
              <View className="flex-row items-center gap-s3 rounded-md bg-warning-bg px-s4 py-s2">
                <Droplet size={24} color={colors.component.dengue} aria-hidden />
                <TextLink href="/learn/dengue" variant="bodyStrong" className="flex-1">
                  {t('landing.dengue')}
                </TextLink>
              </View>
            </View>
          ) : null}

          <View className={cn(inner, 'pb-s8')}>
            <View className="gap-s3 rounded-md bg-surface p-s6">
              <View className="flex-row items-center gap-s2">
                <ShieldCheck size={24} color={colors.brand.navy} aria-hidden />
                <Text variant="title" aria-level={2}>
                  {t('landing.aiTitle')}
                </Text>
              </View>
              <View role="list" className="gap-s2">
                {AI_POINTS.map((key) => (
                  <View key={key} role="listitem" className="flex-row gap-s2">
                    <View className="pt-s1">
                      <Check size={18} color={colors.status.success} aria-hidden />
                    </View>
                    <Text className="flex-1">{t(key)}</Text>
                  </View>
                ))}
              </View>
              <View className="flex-row">
                <TextLink href="/about" variant="bodyStrong">
                  {t('landing.aiMore')}
                </TextLink>
              </View>
            </View>
          </View>
        </View>

        <View role="contentinfo" className="border-t border-line bg-surface">
          <View className={cn(inner, 'gap-s2 py-s6')}>
            <Text variant="small" tone="muted">
              {t('common.notBloodBank')}
            </Text>
            <View className="flex-row flex-wrap gap-x-s6">
              <TextLink href="/about">{t('landing.about')}</TextLink>
              {LEGAL_READY ? <TextLink href="/privacy">{t('landing.privacy')}</TextLink> : null}
              {LEGAL_READY ? <TextLink href="/terms">{t('landing.terms')}</TextLink> : null}
              {config ? <TextLink href={`mailto:${config.contactEmail}`}>{t('landing.contact')}</TextLink> : null}
            </View>
            <Text variant="small" tone="muted">
              {t('landing.student')}
            </Text>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
