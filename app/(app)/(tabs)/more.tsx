/**
 * SCR-M10 · More. Rows for features that are switched off stay hidden (specs §1.9): Can I donate? shows with
 * `features.assistant` (Q-101), Learn and Dengue & platelets with `features.learnPages` (Q-099). "Apply to volunteer"
 * shows to members (SCR-V01; a pending or rejected application is seen there too). "Download / install app" shows on the web always and in the Android app once a
 * release is published (`settings.apkUrl`, Q-073) — before that the page would be empty there.
 * "Verify someone in person" (SCR-V06) is here for admins (specs) and, until the Volunteer tab exists, for volunteers.
 */
import { api } from '@convex/_generated/api';
import { useQuery } from 'convex/react';
import { router } from 'expo-router';
import { Platform } from 'react-native';
import { useTranslation } from 'react-i18next';

import { HelplineButton, ListGroup, ListRow, Screen } from '@/components';
import { Download, Droplet, FileText, HandHeart, Info, MessageCircle, Settings, ShieldCheck } from '@/components/icons';
import { SignOutButton } from '@/features/account/SignOutButton';
import { useAppConfig } from '@/lib/appConfig';
import { useLearnPages } from '@/lib/learnPages';

export default function More() {
  const { t } = useTranslation();
  const me = useQuery(api.profiles.me);
  const config = useAppConfig();
  const learn = useLearnPages();
  const role = me?.profile?.role;
  const verifier = role !== undefined && role !== 'member' && config?.verification.inPerson === true;

  return (
    <Screen root title={t('tabs.more')}>
      <ListGroup>
        {verifier ? (
          <ListRow
            label={t('verifyInPerson.title')}
            icon={ShieldCheck}
            onPress={() => router.push('/volunteer/verify')}
          />
        ) : null}
        <ListRow label={t('settings.title')} icon={Settings} onPress={() => router.push('/settings')} />
        {config?.features.assistant ? (
          <ListRow label={t('assistant.title')} icon={MessageCircle} onPress={() => router.push('/assistant')} />
        ) : null}
        {learn ? <ListRow label={t('more.learn')} icon={FileText} onPress={() => router.push('/learn')} /> : null}
        {learn ? (
          <ListRow label={t('more.dengue')} icon={Droplet} onPress={() => router.push('/learn/dengue')} />
        ) : null}
        {role === 'member' ? (
          <ListRow label={t('more.applyVolunteer')} icon={HandHeart} onPress={() => router.push('/volunteer/apply')} />
        ) : null}
        <ListRow label={t('more.about')} icon={Info} onPress={() => router.push('/about')} />
        {Platform.OS === 'web' || config?.apkUrl ? (
          <ListRow label={t('more.download')} icon={Download} onPress={() => router.push('/download')} />
        ) : null}
      </ListGroup>
      <HelplineButton labelKey="request.fallbackTitle" />
      <SignOutButton />
    </Screen>
  );
}
