/**
 * SCR-A11 · Hospitals & blood banks · `/admin/directory` (F-906, US-A08, Q-089; while `features.directoryUi` is on).
 * Real admins keep the hospital list up to date: one district at a time (active and inactive, by English name), a
 * search on names and short names, **Add hospital** and **Edit** in one form (`HospitalSheet`). No delete — a hospital
 * switched off leaves search and "Hospitals near you". Gate: admins (G-admin); the server answers nothing while the
 * switch is off or for a practice account.
 */
import { api } from '@convex/_generated/api';
import type { Id } from '@convex/_generated/dataModel';
import { useQuery } from 'convex/react';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Banner, Button, Chip, Input, Screen, Select, SkeletonCard, Text, useLanguage } from '@/components';
import { Plus } from '@/components/icons';
import { toBanglaDigits } from '@/lib/dates';

import { HospitalSheet, placeOptions, type Hospital, type Listed } from './HospitalSheet';

export function DirectoryScreen() {
  const { t } = useTranslation();
  const language = useLanguage();
  const [districtId, setDistrictId] = useState<Id<'places'> | null>(null);
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<Hospital | 'new' | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => setQuery(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);
  const loaded = useQuery(api.admin.directory.list, {
    ...(districtId ? { districtId } : {}),
    ...(query ? { text: query } : {}),
  });
  // While another district or search loads, the last answer stays (no blank list, no controls jumping away).
  const [last, setLast] = useState<Listed | null>(null);
  if (loaded && loaded !== last) setLast(loaded);
  const data = loaded === undefined ? (last ?? undefined) : loaded;
  const districtOptions = useMemo(() => placeOptions(data?.districts ?? [], language), [data?.districts, language]);

  if (data === null) {
    return (
      <Screen title={t('admin.directory.title')}>
        <Banner kind="info" text={t('errors.ERR_NOT_FOUND')} />
      </Screen>
    );
  }
  const shownDistrict = data?.districtId ?? null;

  let content;
  if (data === undefined) {
    content = (
      <>
        <SkeletonCard />
        <SkeletonCard />
      </>
    );
  } else if (data.hospitals.length === 0) {
    content = <Text tone="muted">{query ? t('admin.directory.noMatch') : t('admin.directory.empty')}</Text>;
  } else {
    content = (
      <View className="gap-s3">
        {data.hospitals.map((hospital) => (
          <HospitalRow key={hospital._id} hospital={hospital} onEdit={() => setEditing(hospital)} />
        ))}
      </View>
    );
  }

  return (
    <Screen title={t('admin.directory.title')}>
      {districtOptions.length > 1 ? (
        <Select
          label={t('donor.setup.district')}
          value={shownDistrict}
          options={districtOptions}
          onChange={(id) => setDistrictId(id as Id<'places'>)}
        />
      ) : null}
      <Input
        label={t('admin.directory.search')}
        value={text}
        onChangeText={setText}
        autoCorrect={false}
        returnKeyType="search"
      />
      {shownDistrict ? <Button label={t('admin.directory.add')} icon={Plus} onPress={() => setEditing('new')} /> : null}
      {content}
      {editing && data && shownDistrict ? (
        <HospitalSheet
          onClose={() => setEditing(null)}
          districts={data.districts}
          districtId={shownDistrict}
          {...(editing === 'new' ? {} : { hospital: editing })}
        />
      ) : null}
    </Screen>
  );
}

function HospitalRow({ hospital, onEdit }: { hospital: Hospital; onEdit: () => void }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const [main, other] = language === 'bn' ? [hospital.nameBn, hospital.nameEn] : [hospital.nameEn, hospital.nameBn];
  const thana = hospital.upazila ? (language === 'bn' ? hospital.upazila.nameBn : hospital.upazila.nameEn) : null;
  const phone =
    hospital.bloodBankPhone && language === 'bn' ? toBanglaDigits(hospital.bloodBankPhone) : hospital.bloodBankPhone;
  const type = t(`admin.directory.type.${hospital.type}`);
  const inactive = hospital.active ? null : t('admin.directory.inactive');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[t('common.edit'), main, other, type, thana, inactive].filter(Boolean).join(', ')}
      onPress={onEdit}
      className="gap-s2 rounded-md border border-line bg-app p-s4 active:bg-surface web:hover:bg-surface"
    >
      <Text variant="bodyStrong">{main}</Text>
      <Text tone="muted">{other}</Text>
      <View className="flex-row flex-wrap gap-s2">
        <Chip label={type} tone="info" />
        {inactive ? <Chip label={inactive} tone="warning" /> : null}
      </View>
      {thana ? <Text variant="small">{thana}</Text> : null}
      {phone ? (
        <Text variant="small" tone="muted">
          {phone}
        </Text>
      ) : null}
    </Pressable>
  );
}
