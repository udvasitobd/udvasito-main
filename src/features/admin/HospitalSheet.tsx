/**
 * SCR-A11's form (Q-089): add a hospital, or edit one. VAL-30 – VAL-34 are checked here (`checkHospitalFields`, the
 * server's own rules) and again on the server, with VAL-35 (the thana is in the district) and the same-name check; a
 * server error that names a field comes back on that field. Mount it only while open, so it starts from the hospital.
 */
import { api } from '@convex/_generated/api';
import type { Id } from '@convex/_generated/dataModel';
import {
  ADDRESS_MAX_LENGTH,
  checkHospitalFields,
  HOSPITAL_NAME,
  HOSPITAL_TYPES,
  type HospitalType,
} from '@convex/rules/hospitals';
import { useMutation, useQuery } from 'convex/react';
import type { FunctionReturnType } from 'convex/server';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import {
  Banner,
  Button,
  Input,
  Select,
  Sheet,
  SwitchRow,
  useLanguage,
  useToast,
  type SelectOption,
} from '@/components';
import { errorMessage, errorText } from '@/lib/errors';
import { intlLocale, type Language } from '@/lib/language';

export type Listed = NonNullable<FunctionReturnType<typeof api.admin.directory.list>>;
export type Hospital = Listed['hospitals'][number];
export type District = Listed['districts'][number];

type Field = 'nameEn' | 'nameBn' | 'aliases' | 'type' | 'upazilaId' | 'address' | 'bloodBankPhone' | 'location';
const FIELDS: readonly string[] = [
  'nameEn',
  'nameBn',
  'aliases',
  'type',
  'upazilaId',
  'address',
  'bloodBankPhone',
  'location',
];

type Props = {
  onClose: () => void;
  districts: District[];
  /** The district the list shows — a new hospital starts there. */
  districtId: Id<'places'>;
  /** The hospital being edited; without it the sheet adds one. */
  hospital?: Hospital;
};

type Place = { _id: string; nameEn: string; nameBn: string };

/** Places in the reader's language, sorted; a search finds either name. */
export function placeOptions(places: Place[], language: Language): SelectOption<string>[] {
  const locale = intlLocale(language);
  return places
    .map((place) => ({
      value: place._id,
      label: language === 'bn' ? place.nameBn : place.nameEn,
      names: [place.nameEn, place.nameBn],
    }))
    .sort((a, b) => a.label.localeCompare(b.label, locale));
}

export function HospitalSheet({ onClose, districts, districtId: listDistrict, hospital }: Props) {
  const { t } = useTranslation();
  const language = useLanguage();
  const toast = useToast();
  const save = useMutation(api.admin.directory.save);
  const [nameEn, setNameEn] = useState(hospital?.nameEn ?? '');
  const [nameBn, setNameBn] = useState(hospital?.nameBn ?? '');
  const [aliases, setAliases] = useState(hospital?.aliases.join('; ') ?? '');
  const [type, setType] = useState<HospitalType>(hospital?.type ?? 'hospital');
  const [districtId, setDistrictId] = useState<string>(hospital?.districtId ?? listDistrict);
  const [upazilaId, setUpazilaId] = useState<string | null>(hospital?.upazilaId ?? null);
  const [address, setAddress] = useState(hospital?.address ?? '');
  const [phone, setPhone] = useState(hospital?.bloodBankPhone ?? '');
  const [lat, setLat] = useState(hospital ? String(hospital.lat) : '');
  const [lng, setLng] = useState(hospital ? String(hospital.lng) : '');
  const [active, setActive] = useState(hospital?.active ?? true);
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const thanas = useQuery(api.places.list, { level: 'upazila', parentId: districtId as Id<'places'> });
  const districtOptions = useMemo(() => placeOptions(districts, language), [districts, language]);
  const thanaOptions = useMemo(() => placeOptions(thanas ?? [], language), [thanas, language]);
  const typeOptions: SelectOption<HospitalType>[] = HOSPITAL_TYPES.map((value) => ({
    value,
    label: t(`admin.directory.type.${value}`),
  }));

  const submit = async () => {
    const checked = checkHospitalFields({ nameEn, nameBn, aliases, address, bloodBankPhone: phone, lat, lng });
    const found: Partial<Record<Field, string>> = {};
    if (!checked.ok) for (const error of checked.errors) found[error.field as Field] ??= t(error.messageKey);
    if (!upazilaId) found.upazilaId = t('validation.VAL-35.invalid');
    setErrors(found);
    setFailure(null);
    if (!checked.ok || !upazilaId) return;
    setBusy(true);
    try {
      await save({
        ...(hospital ? { hospitalId: hospital._id } : {}),
        nameEn,
        nameBn,
        aliases,
        type,
        districtId: districtId as Id<'places'>,
        upazilaId: upazilaId as Id<'places'>,
        address,
        bloodBankPhone: phone,
        lat,
        lng,
        active,
      });
      toast.show(t('admin.directory.saved'));
      onClose();
    } catch (error) {
      const text = errorText(errorMessage(error), t, language);
      const field = (error as { data?: { field?: string } }).data?.field;
      if (field && FIELDS.includes(field)) setErrors({ [field]: text });
      else setFailure(text);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title={hospital ? (language === 'bn' ? hospital.nameBn : hospital.nameEn) : t('admin.directory.add')}
      footer={<Button label={t('common.save')} block loading={busy} onPress={() => void submit()} />}
    >
      <View className="gap-s4">
        <Input
          label={t('admin.directory.nameEn')}
          value={nameEn}
          onChangeText={setNameEn}
          error={errors.nameEn}
          maxLength={HOSPITAL_NAME.max}
          autoCapitalize="words"
        />
        <Input
          label={t('admin.directory.nameBn')}
          value={nameBn}
          onChangeText={setNameBn}
          error={errors.nameBn}
          maxLength={HOSPITAL_NAME.max}
        />
        <Input
          label={t('admin.directory.aliases')}
          value={aliases}
          onChangeText={setAliases}
          helper={t('admin.directory.aliasesHelper')}
          error={errors.aliases}
          autoCorrect={false}
        />
        <Select label={t('admin.directory.type')} value={type} options={typeOptions} onChange={setType} />
        <Select
          label={t('donor.setup.district')}
          value={districtId}
          options={districtOptions}
          onChange={(id) => {
            if (id === districtId) return;
            setDistrictId(id);
            setUpazilaId(null);
          }}
        />
        <Select
          label={t('donor.setup.upazila')}
          value={upazilaId}
          options={thanaOptions}
          onChange={setUpazilaId}
          error={errors.upazilaId}
        />
        <Input
          label={t('admin.directory.address')}
          value={address}
          onChangeText={setAddress}
          error={errors.address}
          maxLength={ADDRESS_MAX_LENGTH}
        />
        <Input
          label={t('admin.directory.phone')}
          value={phone}
          onChangeText={setPhone}
          helper={t('admin.directory.phoneHelper')}
          error={errors.bloodBankPhone}
          keyboardType="phone-pad"
          inputMode="tel"
          autoComplete="off"
        />
        <Input
          label={t('admin.directory.lat')}
          value={lat}
          onChangeText={setLat}
          keyboardType="decimal-pad"
          inputMode="decimal"
          autoComplete="off"
        />
        <Input
          label={t('admin.directory.lng')}
          value={lng}
          onChangeText={setLng}
          helper={t('admin.directory.locationHelper')}
          error={errors.location}
          keyboardType="decimal-pad"
          inputMode="decimal"
          autoComplete="off"
        />
        <SwitchRow label={t('admin.directory.active')} value={active} onChange={setActive} />
        {failure ? <Banner kind="error" text={failure} /> : null}
      </View>
    </Sheet>
  );
}
