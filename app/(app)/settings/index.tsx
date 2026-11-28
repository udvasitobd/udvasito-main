/**
 * SCR-M06 · Settings: language, Privacy & my data (SCR-M07, P3), terms, privacy notice, sign out. Profile, phone
 * verification and notifications join with their features (specs §1.9).
 */
import { router } from 'expo-router';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { LanguageToggle, ListGroup, ListRow, Screen, Text } from '@/components';
import { FileText, Shield, ShieldCheck } from '@/components/icons';
import { SignOutButton } from '@/features/account/SignOutButton';
import { LEGAL_READY } from '@/features/legal/LegalDoc';

export default function SettingsScreen() {
  const { t } = useTranslation();
  return (
    <Screen title={t('settings.title')}>
      <View className="gap-s2">
        <Text variant="bodyStrong" aria-hidden>
          {t('settings.language')}
        </Text>
        <LanguageToggle large />
      </View>
      <ListGroup>
        <ListRow label={t('settings.myData')} icon={Shield} onPress={() => router.push('/settings/my-data')} />
      </ListGroup>
      {LEGAL_READY ? (
        <ListGroup>
          <ListRow label={t('welcome.terms')} icon={FileText} onPress={() => router.push('/terms')} />
          <ListRow label={t('settings.privacy')} icon={ShieldCheck} onPress={() => router.push('/privacy')} />
        </ListGroup>
      ) : null}
      <SignOutButton />
    </Screen>
  );
}
