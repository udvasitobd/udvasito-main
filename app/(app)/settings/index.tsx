/**
 * SCR-M06 · Settings: language, Profile (name, date of birth, number and its verification; "Edit profile" with the
 * `editProfile` switch — Q-086), Privacy & my data (SCR-M07, P3), terms, privacy notice, sign out. Notifications join
 * with their feature (specs §1.9). The Profile section loads on demand on the web (specs §7.1 first-load budget).
 */
import { api } from '@convex/_generated/api';
import { useMutation, useQuery } from 'convex/react';
import { router, type Href } from 'expo-router';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { LanguageToggle, ListGroup, ListRow, Screen, SkeletonCard, Text } from '@/components';
import { FileText, Shield, ShieldCheck } from '@/components/icons';
import { SignOutButton } from '@/features/account/SignOutButton';
import { LEGAL_READY } from '@/features/legal/LegalDoc';
import { ProfileSection } from '@/features/navigation/lazyScreens';
import { useAppConfig } from '@/lib/appConfig';
import { canVerify } from '@/lib/verification';

const SELF = '/settings';

export default function SettingsScreen() {
  const { t } = useTranslation();
  const me = useQuery(api.profiles.me);
  const config = useAppConfig();
  const updateProfile = useMutation(api.profiles.updateProfile);
  const profile = me?.profile;
  return (
    <Screen title={t('settings.title')}>
      <View className="gap-s2">
        <Text variant="bodyStrong" aria-hidden>
          {t('settings.language')}
        </Text>
        <LanguageToggle large />
      </View>
      {me === undefined ? <SkeletonCard /> : null}
      {profile ? (
        <ProfileSection
          profile={profile}
          canEdit={config?.features.editProfile === true}
          canVerify={canVerify(config)}
          verify={() => router.push(`/verify-phone?next=${encodeURIComponent(SELF)}` as Href)}
          save={async (changes) => {
            await updateProfile(changes);
          }}
        />
      ) : null}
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
