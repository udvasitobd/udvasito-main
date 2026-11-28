/**
 * The areas a volunteer covers (SCR-V01 application, SCR-V02 "Edit areas"): division and district selects, then the
 * thanas of that district or the whole district. Ticks in other districts stay; the chips above list everything chosen
 * (a thana inside a ticked whole district is not listed — the server drops it too).
 */
import { api } from '@convex/_generated/api';
import type { Id } from '@convex/_generated/dataModel';
import { useQuery } from 'convex/react';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Checkbox, Chip, FieldError, Select, Text, useLanguage, type SelectOption } from '@/components';
import { intlLocale } from '@/lib/language';

import { choosePlace, shownAreas, tickUpazila, tickWholeDistrict, type AreaValue } from './applyForm';

type Place = { _id: string; nameEn: string; nameBn: string };
/** Names of the ticked places (and each thana's district), kept while other districts are shown. */
export type AreaNames = Record<string, { nameEn: string; nameBn: string; parentId: string | null }>;

/** Names for areas the server sent back (`getMine`), so the chips can show them before any district is opened. */
export function namesOf(
  areas: readonly { _id: string; nameEn: string; nameBn: string; parentId: string | null }[],
): AreaNames {
  return Object.fromEntries(areas.map((a) => [a._id, { nameEn: a.nameEn, nameBn: a.nameBn, parentId: a.parentId }]));
}

export function AreaPicker<T extends AreaValue>({
  value,
  onChange,
  initialNames,
  error,
}: {
  value: T;
  /** `ticked` is true when an area was ticked or unticked (not when another district was opened). */
  onChange: (next: (value: T) => T, ticked: boolean) => void;
  initialNames: AreaNames;
  error?: string;
}) {
  const { t } = useTranslation();
  const language = useLanguage();
  const [names, setNames] = useState<AreaNames>(initialNames);

  const divisions = useQuery(api.places.list, { level: 'division' });
  const districts = useQuery(
    api.places.list,
    value.divisionId ? { level: 'district', parentId: value.divisionId as Id<'places'> } : 'skip',
  );
  const upazilas = useQuery(
    api.places.list,
    value.districtId ? { level: 'upazila', parentId: value.districtId as Id<'places'> } : 'skip',
  );
  const divisionOptions = usePlaceOptions(divisions, language);
  const districtOptions = usePlaceOptions(districts, language);
  const upazilaOptions = usePlaceOptions(upazilas, language);

  const remember = (places: readonly Place[] | undefined, id: string, parentId: string | null) => {
    const place = places?.find((p) => p._id === id);
    if (place) setNames((n) => ({ ...n, [id]: { nameEn: place.nameEn, nameBn: place.nameBn, parentId } }));
  };

  const district = value.districtId;
  const wholeDistrict = district !== null && value.districtIds.includes(district);
  const chosen = shownAreas(value, (id) => names[id]?.parentId ?? null).flatMap((area) => {
    const place = names[area.id];
    if (!place) return [];
    const label = language === 'bn' ? place.nameBn : place.nameEn;
    return [{ id: area.id, label: area.whole ? `${label} · ${t('volunteer.apply.wholeDistrict')}` : label }];
  });

  return (
    <View className="gap-s3">
      <Text variant="title" accessibilityRole="header">
        {t('volunteer.apply.areas')}
      </Text>
      {chosen.length > 0 ? (
        <View className="flex-row flex-wrap gap-s2">
          {chosen.map((area) => (
            <Chip key={area.id} label={area.label} tone="brand" />
          ))}
        </View>
      ) : null}
      <Select
        label={t('donor.setup.division')}
        value={value.divisionId}
        options={divisionOptions}
        onChange={(id) => onChange((v) => choosePlace(v, 'division', id), false)}
      />
      <Select
        label={t('donor.setup.district')}
        value={value.districtId}
        options={districtOptions}
        disabled={!value.divisionId}
        onChange={(id) => {
          remember(districts, id, value.divisionId);
          onChange((v) => choosePlace(v, 'district', id), false);
        }}
      />
      {district !== null ? (
        <View className="gap-s1">
          <Checkbox
            label={t('volunteer.apply.wholeDistrict')}
            checked={wholeDistrict}
            onChange={(on) => onChange((v) => tickWholeDistrict(v, district, on), true)}
          />
          {upazilaOptions.map((option) => (
            <Checkbox
              key={option.value}
              label={option.label}
              checked={wholeDistrict || value.upazilaIds.includes(option.value)}
              disabled={wholeDistrict}
              onChange={(on) => {
                remember(upazilas, option.value, district);
                onChange((v) => tickUpazila(v, option.value, on), true);
              }}
            />
          ))}
        </View>
      ) : null}
      {error ? <FieldError text={error} /> : null}
    </View>
  );
}

function usePlaceOptions(places: readonly Place[] | undefined, language: 'en' | 'bn'): SelectOption<string>[] {
  return useMemo(() => {
    const locale = intlLocale(language);
    return (places ?? [])
      .map((p) => ({ value: p._id, label: language === 'bn' ? p.nameBn : p.nameEn, names: [p.nameEn, p.nameBn] }))
      .sort((a, b) => a.label.localeCompare(b.label, locale));
  }, [places, language]);
}
