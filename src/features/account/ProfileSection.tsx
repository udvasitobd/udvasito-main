/**
 * SCR-M06 · Settings — Profile (F-105, US-D13, Q-086): name, date of birth (never editable), mobile number and whether
 * it is verified, with "Verify" when a method works. "Edit profile" (switch `editProfile`) opens the form in place:
 * name and number. A new number needs a new verification — the server makes it unverified (`profiles.updateProfile`)
 * and this section then shows "Phone not yet verified" with "Verify". Loaded on demand (`lazyScreens.tsx`).
 */
import { checkName, checkPhone, NAME_MAX_LENGTH } from '@convex/rules/validation';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Banner, Button, Chip, Input, Text, useLanguage, useToast } from '@/components';
import { CircleAlert, CircleCheck, Pencil } from '@/components/icons';
import { formatCalendarDate } from '@/lib/dates';
import { errorMessage } from '@/lib/errors';
import { displayPhone } from '@/lib/phone';

export type ProfileFacts = { name: string; dateOfBirth: string; phone: string; phoneVerified: boolean };
export type ProfileSectionProps = {
  profile: ProfileFacts;
  /** `features.editProfile`. */
  canEdit: boolean;
  /** A verification method works (`canVerify`); "Verify" is shown only then. */
  canVerify: boolean;
  verify: () => void;
  /** Resolves once saved; throws a Convex error to show it. */
  save: (changes: { name: string; phone: string }) => Promise<void>;
};

type FieldName = 'name' | 'phone';
type Errors = Partial<Record<FieldName, string>>;

const PHONE_PREFIX = '+88';

function Fact({ label, value, spoken }: { label: string; value: string; spoken?: string }) {
  return (
    <View className="gap-s1">
      <Text variant="small" tone="muted">
        {label}
      </Text>
      <Text variant="bodyStrong" selectable {...(spoken ? { accessibilityLabel: spoken } : {})}>
        {value}
      </Text>
    </View>
  );
}

function ProfileForm({ profile, save, close }: Pick<ProfileSectionProps, 'profile' | 'save'> & { close: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const [name, setName] = useState(profile.name);
  const [phone, setPhone] = useState(
    profile.phone.startsWith(PHONE_PREFIX) ? profile.phone.slice(PHONE_PREFIX.length) : profile.phone,
  );
  const [errors, setErrors] = useState<Errors>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  /** Editing a field clears its message; the next Save checks again. */
  const edit = (field: FieldName, set: (value: string) => void) => (value: string) => {
    set(value);
    if (errors[field]) setErrors(({ [field]: _cleared, ...rest }) => rest);
  };

  /** VAL-01/03 on the device for instant messages; the server checks again. */
  const validate = (): Errors => {
    const found: Errors = {};
    const n = checkName(name);
    if (!n.ok) found.name = t(n.error.messageKey, n.error.params ?? {});
    const p = checkPhone(phone);
    if (!p.ok) found.phone = t(p.error.messageKey, p.error.params ?? {});
    return found;
  };

  const submit = async () => {
    // The number's "done" key can send while a save is still on its way.
    if (busy) return;
    setBanner(null);
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setBusy(true);
    try {
      await save({ name, phone });
      toast.show(t('settings.profileSaved'));
      close();
    } catch (error) {
      const message = errorMessage(error);
      const field = (error as { data?: { field?: string } }).data?.field;
      if (message.code === 'ERR_VALIDATION' && (field === 'name' || field === 'phone')) {
        setErrors({ [field]: t(message.key, message.params ?? {}) });
      } else {
        setBanner(t(message.key, message.params ?? {}));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <View className="gap-s4">
      {banner ? <Banner kind="error" text={banner} /> : null}
      <Input
        label={t('onboarding.name')}
        value={name}
        onChangeText={edit('name', setName)}
        error={errors.name}
        maxLength={NAME_MAX_LENGTH}
        counter
        autoComplete="name"
        textContentType="name"
        autoCapitalize="words"
        returnKeyType="next"
      />
      <Input
        label={t('onboarding.phone')}
        value={phone}
        onChangeText={edit('phone', setPhone)}
        helper={t('settings.phoneChangeNote')}
        error={errors.phone}
        prefix={PHONE_PREFIX}
        keyboardType="phone-pad"
        inputMode="tel"
        autoComplete="tel"
        textContentType="telephoneNumber"
        returnKeyType="done"
        onSubmitEditing={() => void submit()}
      />
      <View className="flex-row flex-wrap gap-s2">
        <Button label={t('common.save')} loading={busy} onPress={() => void submit()} />
        <Button label={t('common.cancel')} variant="secondary" disabled={busy} onPress={close} />
      </View>
    </View>
  );
}

export function ProfileSection({ profile, canEdit, canVerify, verify, save }: ProfileSectionProps) {
  const { t } = useTranslation();
  const language = useLanguage();
  const [editing, setEditing] = useState(false);
  const shownPhone = displayPhone(profile.phone);

  return (
    <View className="gap-s3">
      <Text variant="heading" accessibilityRole="header">
        {t('settings.profile')}
      </Text>
      {editing && canEdit ? (
        <ProfileForm profile={profile} save={save} close={() => setEditing(false)} />
      ) : (
        <>
          <View className="gap-s3 rounded-md border border-line bg-app p-s4">
            <Fact label={t('onboarding.name')} value={profile.name} />
            <Fact label={t('onboarding.dob')} value={formatCalendarDate(profile.dateOfBirth, language)} />
            <Fact
              label={t('onboarding.phone')}
              value={shownPhone}
              spoken={shownPhone.replace('-', '').split('').join(' ')}
            />
            {profile.phoneVerified ? (
              <Chip label={t('settings.phoneVerified')} tone="success" icon={CircleCheck} />
            ) : (
              <View className="flex-row flex-wrap items-center gap-s2">
                <Chip label={t('alert.unverified')} tone="warning" icon={CircleAlert} />
                {canVerify ? (
                  <Button label={t('home.verifyCta')} variant="secondary" size="sm" onPress={verify} />
                ) : null}
              </View>
            )}
          </View>
          {canEdit ? (
            <Button
              label={t('settings.editProfile')}
              variant="secondary"
              icon={Pencil}
              onPress={() => setEditing(true)}
            />
          ) : null}
        </>
      )}
    </View>
  );
}
