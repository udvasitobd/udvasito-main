/**
 * SCR-V07 · Campus drives · `/volunteer/drives` (F-708, Q-078). Approved volunteers see the open drives; admins also
 * the ended ones (after the open ones) and start new ones. Newest first, live sign-up counts. While
 * `features.campaignStats` is off, or in the Practice area, the server says "not found" and the route's error
 * boundary shows it.
 */
import { api } from '@convex/_generated/api';
import { useQuery } from 'convex/react';
import type { FunctionReturnType } from 'convex/server';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Button, Chip, Screen, SkeletonCard, Text, useLanguage } from '@/components';
import { Plus, QrCode } from '@/components/icons';
import { toBanglaDigits } from '@/lib/dates';
import { colors } from '@/theme/tokens';

import { DriveSheet } from './DriveSheet';

type Drive = FunctionReturnType<typeof api.campaigns.list>[number];

/** Admins and super-admins start, edit, end and reopen drives (the server checks it again). */
export function useDriveAdmin(): boolean {
  const role = useQuery(api.profiles.me)?.profile?.role;
  return role === 'admin' || role === 'superadmin';
}

/** `admin.drives.signups` with the reader's digits. */
export function useSignupsText(): (n: number) => string {
  const { t } = useTranslation();
  const language = useLanguage();
  return (n) => t('admin.drives.signups', { n: language === 'bn' ? toBanglaDigits(String(n)) : String(n) });
}

export function DrivesScreen() {
  const { t } = useTranslation();
  const drives = useQuery(api.campaigns.list, {});
  const admin = useDriveAdmin();
  const [creating, setCreating] = useState(false);

  let content;
  if (drives === undefined) {
    content = (
      <>
        <SkeletonCard />
        <SkeletonCard />
      </>
    );
  } else if (drives.length === 0) {
    content = (
      <View className="gap-s2 rounded-md border border-line bg-surface p-s4">
        <Text>{t('admin.drives.empty')}</Text>
        {admin ? <Text tone="muted">{t('admin.drives.emptyAdmin')}</Text> : null}
      </View>
    );
  } else {
    content = drives.map((drive) => <DriveRow key={drive._id} drive={drive} />);
  }

  return (
    <Screen title={t('admin.drives.title')}>
      <Text>{t('admin.drives.body')}</Text>
      {admin ? <Button label={t('admin.drives.new')} icon={Plus} onPress={() => setCreating(true)} /> : null}
      {content}
      {admin && creating ? <DriveSheet onClose={() => setCreating(false)} /> : null}
    </Screen>
  );
}

function DriveRow({ drive }: { drive: Drive }) {
  const { t } = useTranslation();
  const signups = useSignupsText()(drive.signups);
  const status = drive.active ? t('admin.drives.statusOpen') : t('admin.drives.statusEnded');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[drive.name, drive.institution, drive.code, signups, status].filter(Boolean).join(', ')}
      onPress={() => router.push({ pathname: '/volunteer/drives/[code]', params: { code: drive.code } })}
      className="min-h-touch gap-s2 rounded-md border border-line bg-app p-s4 active:bg-surface web:hover:bg-surface"
    >
      <View className="flex-row items-start gap-s3" aria-hidden>
        <Text variant="bodyStrong" className="flex-1">
          {drive.name}
        </Text>
        <Chip label={status} tone={drive.active ? 'success' : 'neutral'} />
      </View>
      {drive.institution ? (
        <Text tone="muted" aria-hidden>
          {drive.institution}
        </Text>
      ) : null}
      <View className="flex-row flex-wrap items-center gap-s2" aria-hidden>
        <QrCode size={18} color={colors.text.muted} />
        <Text variant="small" tone="muted" className="flex-1">
          {drive.code}
        </Text>
        <Text variant="small">{signups}</Text>
      </View>
    </Pressable>
  );
}
