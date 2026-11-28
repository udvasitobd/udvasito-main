/**
 * SCR-V01 · Become a volunteer · `/volunteer/apply` (specs §3.5, story V01). Open to every member (G7 exception).
 * A verified number is required to send (`ERR_PHONE_NOT_VERIFIED`). States: pending → status card; rejected → the
 * reason and the form again (Q-042); the form itself is `src/features/volunteer/ApplyScreen.tsx`.
 */
import { api } from '@convex/_generated/api';
import { useQuery } from 'convex/react';
import { useTranslation } from 'react-i18next';

import { Banner, Screen } from '@/components';
import { LoadingScreen } from '@/features/account/Gate';
import { ApplyScreen } from '@/features/volunteer/ApplyScreen';
import { applyFormFrom, emptyApplyForm } from '@/features/volunteer/applyForm';

export default function VolunteerApply() {
  const { t } = useTranslation();
  const me = useQuery(api.profiles.me);
  const mine = useQuery(api.volunteers.getMine);

  if (!me?.profile || mine === undefined) return <LoadingScreen />;
  if (mine?.status === 'pending') {
    return (
      <Screen title={t('volunteer.apply.title')}>
        <Banner kind="success" text={t('volunteer.apply.pending')} />
      </Screen>
    );
  }
  const previous = mine && mine.status !== 'approved' ? mine : null;
  return (
    <ApplyScreen
      phoneVerified={me.profile.phoneVerified}
      rejectedReason={mine?.status === 'rejected' ? (mine.reviewReason ?? '') : null}
      initial={previous ? applyFormFrom(previous) : emptyApplyForm()}
      initialNames={Object.fromEntries(
        (previous?.areas ?? []).map((a) => [a._id, { nameEn: a.nameEn, nameBn: a.nameBn, parentId: a.parentId }]),
      )}
    />
  );
}
