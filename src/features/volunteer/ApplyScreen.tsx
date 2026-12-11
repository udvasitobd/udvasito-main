/**
 * SCR-V01's form (specs §3.5, story V01): areas — thanas of one district at a time, or the whole district; ticks in
 * other districts stay — institution, motivation, the number-display consent, and the verified-number notice.
 * `app/(app)/volunteer/apply.tsx` loads the data and picks the state.
 */
import { api } from '@convex/_generated/api';
import type { Id } from '@convex/_generated/dataModel';
import { MOTIVATION_MAX, SHORT_TEXT_MAX_LENGTH } from '@convex/rules/validation';
import { useMutation } from 'convex/react';
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Banner, Button, Checkbox, FieldError, Input, Screen, Text } from '@/components';
import { AreaPicker } from '@/features/navigation/lazyScreens';
import { useAppConfig } from '@/lib/appConfig';
import { errorMessage } from '@/lib/errors';
import { canVerify } from '@/lib/verification';

import { applyErrors, toApplyArgs, type ApplyErrors, type ApplyField, type ApplyForm } from './applyForm';
import type { AreaNames } from './areaNames';

const SELF_HREF = '/volunteer/apply';
const FIELDS: readonly ApplyField[] = ['areas', 'institution', 'motivation', 'consent'];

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
  const config = useAppConfig();
  const apply = useMutation(api.volunteers.apply);

  const [form, setForm] = useState<ApplyForm>(initial);
  const [errors, setErrors] = useState<ApplyErrors>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const change = (next: (f: ApplyForm) => ApplyForm, clear: ApplyField[] = []) => {
    setForm(next);
    if (clear.length > 0)
      setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !clear.includes(k as ApplyField))));
  };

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

      <AreaPicker
        value={form}
        onChange={(next, ticked) => change(next, ticked ? ['areas'] : [])}
        initialNames={initialNames}
        error={errors.areas ? t(errors.areas) : undefined}
      />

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
