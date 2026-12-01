/**
 * The campus-drive form (Q-078): SCR-V07 "New drive" (name, institution, code → "Start drive" → SCR-V08) and SCR-V08
 * "Edit drive" (name and institution — the code in the link never changes). VAL-28/29/22 are checked here and again
 * on the server; a taken code comes back on the code field. Mount it only while open, so it starts from the drive.
 */
import { api } from '@convex/_generated/api';
import type { Id } from '@convex/_generated/dataModel';
import {
  checkDriveCode,
  checkDriveName,
  checkShortText,
  DRIVE_CODE_MAX,
  DRIVE_NAME_MAX,
  SHORT_TEXT_MAX_LENGTH,
} from '@convex/rules/validation';
import { useMutation } from 'convex/react';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Banner, Button, Input, Sheet, useLanguage, useToast } from '@/components';
import { errorMessage, errorText } from '@/lib/errors';

type Field = 'name' | 'institution' | 'code';
type Errors = Partial<Record<Field, string>>;

type Props = {
  onClose: () => void;
  /** The drive being edited; without it the sheet starts a new drive. */
  drive?: { _id: Id<'campaigns'>; name: string; institution: string | null };
};

export function DriveSheet({ onClose, drive }: Props) {
  const { t } = useTranslation();
  const language = useLanguage();
  const toast = useToast();
  const create = useMutation(api.campaigns.create);
  const update = useMutation(api.campaigns.update);
  const [name, setName] = useState(drive?.name ?? '');
  const [institution, setInstitution] = useState(drive?.institution ?? '');
  const [code, setCode] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    const checkedName = checkDriveName(name);
    const checkedInstitution = checkShortText(institution, 'institution');
    const checkedCode = checkDriveCode(code);
    const found: Errors = {};
    if (!checkedName.ok) found.name = t(checkedName.error.messageKey);
    if (!checkedInstitution.ok) found.institution = t(checkedInstitution.error.messageKey);
    if (!drive && !checkedCode.ok) found.code = t(checkedCode.error.messageKey);
    setErrors(found);
    setFailure(null);
    if (!checkedName.ok || !checkedInstitution.ok || Object.keys(found).length > 0) return;
    const fields = {
      name: checkedName.value,
      ...(checkedInstitution.value !== undefined ? { institution: checkedInstitution.value } : {}),
    };
    setBusy(true);
    try {
      if (drive) {
        await update({ campaignId: drive._id, ...fields });
        toast.show(t('admin.drives.saved'));
        onClose();
      } else if (checkedCode.ok) {
        const created = await create({ code: checkedCode.value, ...fields });
        toast.show(t('admin.drives.saved'));
        onClose();
        router.push({ pathname: '/volunteer/drives/[code]', params: { code: created.code } });
      }
    } catch (error) {
      const text = errorText(errorMessage(error), t, language);
      const field = (error as { data?: { field?: string } }).data?.field;
      if (field === 'name' || field === 'institution' || field === 'code') setErrors({ [field]: text });
      else setFailure(text);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title={drive ? t('admin.drives.edit') : t('admin.drives.new')}
      footer={
        <Button
          label={drive ? t('common.save') : t('admin.drives.start')}
          block
          loading={busy}
          onPress={() => void save()}
        />
      }
    >
      <View className="gap-s4">
        <Input
          label={t('admin.drives.name')}
          value={name}
          onChangeText={setName}
          helper={t('admin.drives.nameHint')}
          error={errors.name}
          maxLength={DRIVE_NAME_MAX}
        />
        <Input
          label={t('admin.drives.institution')}
          value={institution}
          onChangeText={setInstitution}
          error={errors.institution}
          maxLength={SHORT_TEXT_MAX_LENGTH}
        />
        {drive ? null : (
          <Input
            label={t('admin.drives.code')}
            value={code}
            onChangeText={(value) => setCode(value.toUpperCase())}
            helper={t('admin.drives.codeHint')}
            error={errors.code}
            maxLength={DRIVE_CODE_MAX}
            autoCapitalize="characters"
            autoCorrect={false}
            autoComplete="off"
          />
        )}
        {failure ? <Banner kind="error" text={failure} /> : null}
      </View>
    </Sheet>
  );
}
