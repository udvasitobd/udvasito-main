/**
 * SCR-V01's form (specs §3.5, story V01): areas — thanas of one district at a time, or the whole district; ticks in
 * other districts stay — institution, motivation, the number-display consent, and the verified-number notice.
 * `app/(app)/volunteer/apply.tsx` loads the data and picks the state.
 */
import { api } from '@convex/_generated/api';
import type { Id } from '@convex/_generated/dataModel';
import { MOTIVATION_MAX, SHORT_TEXT_MAX_LENGTH } from '@convex/rules/validation';
import { useMutation, useQuery } from 'convex/react';
import { router, type Href } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import {
  Banner,
  Button,
  Checkbox,
  Chip,
  FieldError,
  Input,
  Screen,
  Select,
  Text,
  useLanguage,
  type SelectOption,
} from '@/components';
import { useAppConfig } from '@/lib/appConfig';
import { errorMessage } from '@/lib/errors';
import { intlLocale } from '@/lib/language';
import { canVerify } from '@/lib/verification';

import {
  applyErrors,
  choosePlace,
  shownAreas,
  tickUpazila,
  tickWholeDistrict,
  toApplyArgs,
  type ApplyErrors,
  type ApplyField,
  type ApplyForm,
} from './applyForm';

const SELF_HREF = '/volunteer/apply';
const FIELDS: readonly ApplyField[] = ['areas', 'institution', 'motivation', 'consent'];

type Place = { _id: string; nameEn: string; nameBn: string };
/** Names of the ticked places (and each thana's district), kept while other districts are shown. */
export type AreaNames = Record<string, { nameEn: string; nameBn: string; parentId: string | null }>;

export function ApplyScreen({
  phoneVerified,
  rejectedReason,
  initial,
  initialNames,
}: {
  phoneVerified: boolean;
  rejectedReason: string | null;
  initial: ApplyForm;
  initialNames: AreaNames;
}) {
  const { t } = useTranslation();
  const language = useLanguage();
  const config = useAppConfig();
  const apply = useMutation(api.volunteers.apply);

  const [form, setForm] = useState<ApplyForm>(initial);
  const [names, setNames] = useState<AreaNames>(initialNames);
  const [errors, setErrors] = useState<ApplyErrors>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const divisions = useQuery(api.places.list, { level: 'division' });
  const districts = useQuery(
    api.places.list,
    form.divisionId ? { level: 'district', parentId: form.divisionId as Id<'places'> } : 'skip',
  );
  const upazilas = useQuery(
    api.places.list,
    form.districtId ? { level: 'upazila', parentId: form.districtId as Id<'places'> } : 'skip',
  );
  const divisionOptions = usePlaceOptions(divisions, language);
  const districtOptions = usePlaceOptions(districts, language);
  const upazilaOptions = usePlaceOptions(upazilas, language);

  const nameOf = (id: string) => {
    const place = names[id];
    return place ? (language === 'bn' ? place.nameBn : place.nameEn) : null;
  };
  const remember = (places: readonly Place[] | undefined, id: string, parentId: string | null) => {
    const place = places?.find((p) => p._id === id);
    if (place) setNames((n) => ({ ...n, [id]: { nameEn: place.nameEn, nameBn: place.nameBn, parentId } }));
  };
  const change = (next: (f: ApplyForm) => ApplyForm, clear: ApplyField[] = []) => {
    setForm(next);
    if (clear.length > 0)
      setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !clear.includes(k as ApplyField))));
  };

  const district = form.districtId;
  const wholeDistrict = district !== null && form.districtIds.includes(district);
  const chosen = shownAreas(form, (id) => names[id]?.parentId ?? null).flatMap((area) => {
    const label = nameOf(area.id);
    if (label === null) return [];
    return [{ id: area.id, label: area.whole ? `${label} · ${t('volunteer.apply.wholeDistrict')}` : label }];
  });

  const send = async () => {
    const found = applyErrors(form);
    setErrors(found);
    setBanner(null);
    if (Object.keys(found).length > 0) return;
    const consentVersion = config?.consentVersion;
    if (!consentVersion) {
      setBanner(t('errors.ERR_INTERNAL'));
      return;
    }
    const args = toApplyArgs(form, consentVersion);
    setBusy(true);
    try {
      await apply({
        ...args,
        upazilaIds: args.upazilaIds as Id<'places'>[],
        districtIds: args.districtIds as Id<'places'>[],
      });
      // The pending card replaces this form as soon as the query updates.
    } catch (error) {
      const message = errorMessage(error);
      const field = (error as { data?: { field?: string } }).data?.field as ApplyField | undefined;
      if (message.code === 'ERR_VALIDATION' && field && FIELDS.includes(field)) setErrors({ [field]: message.key });
      else setBanner(t(message.key, message.params ?? {}));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      title={t('volunteer.apply.title')}
      footer={
        <Button
          label={t('volunteer.apply.submit')}
          block
          loading={busy}
          disabled={!phoneVerified}
          onPress={() => void send()}
        />
      }
    >
      <Text>{t('volunteer.apply.body')}</Text>
      {rejectedReason !== null ? (
        <Banner kind="warning" text={t('volunteer.apply.rejected', { reason: rejectedReason })} />
      ) : null}
      {!phoneVerified ? (
        <Banner
          kind="warning"
          text={t('errors.ERR_PHONE_NOT_VERIFIED')}
          action={
            canVerify(config) ? (
              <Button
                label={t('home.verifyCta')}
                variant="secondary"
                size="sm"
                onPress={() => router.push(`/verify-phone?next=${encodeURIComponent(SELF_HREF)}` as Href)}
              />
            ) : undefined
          }
        />
      ) : null}
      {banner ? <Banner kind="error" text={banner} /> : null}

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
          value={form.divisionId}
          options={divisionOptions}
          onChange={(id) => change((f) => choosePlace(f, 'division', id))}
        />
        <Select
          label={t('donor.setup.district')}
          value={form.districtId}
          options={districtOptions}
          disabled={!form.divisionId}
          onChange={(id) => {
            remember(districts, id, form.divisionId);
            change((f) => choosePlace(f, 'district', id));
          }}
        />
        {district !== null ? (
          <View className="gap-s1">
            <Checkbox
              label={t('volunteer.apply.wholeDistrict')}
              checked={wholeDistrict}
              onChange={(on) => change((f) => tickWholeDistrict(f, district, on), ['areas'])}
            />
            {upazilaOptions.map((option) => (
              <Checkbox
                key={option.value}
                label={option.label}
                checked={wholeDistrict || form.upazilaIds.includes(option.value)}
                disabled={wholeDistrict}
                onChange={(on) => {
                  remember(upazilas, option.value, district);
                  change((f) => tickUpazila(f, option.value, on), ['areas']);
                }}
              />
            ))}
          </View>
        ) : null}
        {errors.areas ? <FieldError text={t(errors.areas)} /> : null}
      </View>

      <Input
        label={t('donor.setup.institution')}
        value={form.institution}
        onChangeText={(institution) => change((f) => ({ ...f, institution }), ['institution'])}
        maxLength={SHORT_TEXT_MAX_LENGTH}
        counter
        error={errors.institution ? t(errors.institution) : undefined}
      />
      <Input
        label={t('volunteer.apply.why')}
        value={form.motivation}
        onChangeText={(motivation) => change((f) => ({ ...f, motivation }), ['motivation'])}
        maxLength={MOTIVATION_MAX}
        counter
        multiline
        numberOfLines={4}
        error={errors.motivation ? t(errors.motivation) : undefined}
      />
      <View className="gap-s1">
        <Checkbox
          label={t('volunteer.apply.consent')}
          checked={form.consent}
          onChange={(consent) => change((f) => ({ ...f, consent }), ['consent'])}
        />
        {errors.consent ? <FieldError text={t(errors.consent)} /> : null}
      </View>
    </Screen>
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
