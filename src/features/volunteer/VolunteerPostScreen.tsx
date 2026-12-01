/**
 * SCR-V05 · Post for a family · `/volunteer/post` (F-211, US-V04, Q-080). Approved volunteers and admins (G7), only
 * while `features.volunteerPost` is on — otherwise "not found" here, and `ERR_FORBIDDEN` from `requests.create`. The
 * same in the Practice area. The form is SCR-M02's (`RequestFormScreen` with `family`); after posting the volunteer
 * follows the request on SCR-M03 until the family takes it over.
 */
import { api } from '@convex/_generated/api';
import { useQuery } from 'convex/react';
import { useTranslation } from 'react-i18next';

import { ErrorState, Screen } from '@/components';
import { LoadingScreen } from '@/features/account/Gate';
import { RequestFormScreen } from '@/features/request/RequestFormScreen';
import { emptyRequestForm } from '@/features/request/requestForm';
import { useAppConfig } from '@/lib/appConfig';

export function VolunteerPostScreen() {
  const { t } = useTranslation();
  const config = useAppConfig();
  const me = useQuery(api.profiles.me);
  if (config === undefined || !me?.profile) return <LoadingScreen />;
  if (!config.features.volunteerPost) {
    return (
      <Screen title={t('admin.volunteerPost.title')}>
        <ErrorState code="ERR_NOT_FOUND" />
      </Screen>
    );
  }
  // The contact number is the family's, from the post — never the volunteer's own.
  return (
    <RequestFormScreen
      family={{
        title: t('admin.volunteerPost.title'),
        body: t('admin.volunteerPost.body'),
        paste: t('admin.volunteerPost.paste'),
        contactHelp: t('admin.volunteerPost.contactHelp'),
        pasteFirst: t('admin.volunteerPost.pasteFirst'),
      }}
      initial={emptyRequestForm({ dengue: false })}
      phoneVerified={me.profile.phoneVerified}
    />
  );
}
