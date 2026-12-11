/**
 * SCR-V02 "Edit areas" · `/volunteer/areas` (Q-044): the same picker as the application; Save sends
 * `volunteers.setAreas` (VAL-16 here and on the server) and goes back to the duty card.
 */
import { api } from '@convex/_generated/api';
import type { Id } from '@convex/_generated/dataModel';
import { checkVolunteerAreas } from '@convex/rules/validation';
import { useMutation } from 'convex/react';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Banner, Button, Screen } from '@/components';
import { AreaPicker } from '@/features/navigation/lazyScreens';
import { errorMessage } from '@/lib/errors';

import type { AreaValue } from './applyForm';
import type { AreaNames } from './areaNames';

export function AreasScreen({ initial, initialNames }: { initial: AreaValue; initialNames: AreaNames }) {
  const { t } = useTranslation();
  const setAreas = useMutation(api.volunteers.setAreas);
  const [value, setValue] = useState<AreaValue>(initial);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    const checked = checkVolunteerAreas(value.upazilaIds, value.districtIds);
    setBanner(null);
    if (!checked.ok) {
      setError(t(checked.error.messageKey));
      return;
    }
    setBusy(true);
    try {
      await setAreas({
        upazilaIds: value.upazilaIds as Id<'places'>[],
        districtIds: value.districtIds as Id<'places'>[],
      });
      if (router.canGoBack()) router.back();
      else router.replace('/volunteer');
    } catch (e) {
      const message = errorMessage(e);
      if (message.code === 'ERR_VALIDATION') setError(t(message.key, message.params ?? {}));
      else setBanner(t(message.key, message.params ?? {}));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      title={t('volunteer.editAreas')}
      footer={<Button label={t('common.save')} block loading={busy} onPress={() => void save()} />}
    >
      {banner ? <Banner kind="error" text={banner} /> : null}
      <AreaPicker
        value={value}
        onChange={(next, ticked) => {
          setValue(next);
          if (ticked) setError(null);
        }}
        initialNames={initialNames}
        error={error ?? undefined}
      />
    </Screen>
  );
}
