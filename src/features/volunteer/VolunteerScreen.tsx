/**
 * SCR-V02 · Volunteer (specs §3 SCR-V02, stories V02, V09): the duty card — switch, since when, the areas and "Edit
 * areas", the reminder — then the links (verify someone in person, post for a family, campus drives). The request
 * board joins below it (F-703).
 * Before approval (an admin who never applied, or an application waiting) it shows where things stand instead.
 */
import { api } from '@convex/_generated/api';
import { useQuery } from 'convex/react';
import type { FunctionReturnType } from 'convex/server';
import { router, type Href } from 'expo-router';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Banner, Button, Chip, ListGroup, ListRow, Screen, SkeletonCard, Text, useLanguage } from '@/components';
import { BadgeCheck, ClipboardList, FileText, HandHeart, QrCode } from '@/components/icons';
import { areaLabel } from '@/features/admin/words';
import { useAppConfig } from '@/lib/appConfig';

import { Board } from './Board';
import { DutySwitch } from './DutySwitch';

export function VolunteerScreen() {
  const { t } = useTranslation();
  const config = useAppConfig();
  const mine = useQuery(api.volunteers.getMine);
  // Campus drives are real only (Q-078): never offered in the Practice area.
  const practice = useQuery(api.profiles.me)?.profile?.isDemo !== false;
  const slips = useQuery(api.slips.queue, config?.features.slips && mine?.status === 'approved' ? {} : 'skip');

  if (mine === undefined) {
    return (
      <Screen root title={t('volunteer.title')}>
        <SkeletonCard />
      </Screen>
    );
  }

  if (mine?.status !== 'approved') {
    return (
      <Screen root title={t('volunteer.title')}>
        {mine?.status === 'pending' ? (
          <Banner kind="success" text={t('volunteer.apply.pending')} />
        ) : (
          <>
            <Text>{t('volunteer.apply.body')}</Text>
            <Button label={t('more.applyVolunteer')} icon={HandHeart} onPress={() => router.push('/volunteer/apply')} />
          </>
        )}
      </Screen>
    );
  }

  return (
    <Screen root title={t('volunteer.title')}>
      <DutyCard mine={mine} />
      <Board />
      <ListGroup>
        {config?.verification.inPerson ? (
          <ListRow
            label={t('verifyInPerson.title')}
            icon={BadgeCheck}
            onPress={() => router.push('/volunteer/verify')}
          />
        ) : null}
        {config?.features.slips ? (
          <ListRow
            label={t('slips.title')}
            icon={FileText}
            badge={slips?.length ?? 0}
            onPress={() => router.push('/volunteer/slips')}
          />
        ) : null}
        {config?.features.volunteerPost ? (
          <ListRow
            label={t('admin.volunteerPost.title')}
            icon={ClipboardList}
            onPress={() => router.push('/volunteer/post')}
          />
        ) : null}
        {config?.features.campaignStats && !practice ? (
          <ListRow
            label={t('admin.drives.title')}
            icon={QrCode}
            onPress={() => router.push('/volunteer/drives' as Href)}
          />
        ) : null}
      </ListGroup>
    </Screen>
  );
}

type Mine = NonNullable<FunctionReturnType<typeof api.volunteers.getMine>>;

/** SCR-V02 §1: the switch, since when, the reminder, the areas and "Edit areas". */
export function DutyCard({ mine }: { mine: Mine }) {
  const { t } = useTranslation();
  const language = useLanguage();
  return (
    <View className="gap-s3 rounded-md border border-line bg-app p-s4">
      <DutySwitch label={t('volunteer.onDuty')} onDuty={mine.onDuty} onDutySince={mine.onDutySince} />
      <Text variant="small" tone="muted">
        {t('volunteer.dutyNote')}
      </Text>
      <View className="gap-s2">
        <Text variant="small" tone="muted">
          {t('volunteer.apply.areas')}
        </Text>
        <View className="flex-row flex-wrap gap-s2">
          {mine.areas.map((area) => (
            <Chip key={area._id} label={areaLabel(area, language, t)} />
          ))}
        </View>
      </View>
      <Button
        label={t('volunteer.editAreas')}
        variant="secondary"
        size="sm"
        onPress={() => router.push('/volunteer/areas')}
      />
    </View>
  );
}
