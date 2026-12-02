/**
 * SCR-A10 · change one rule setting (F-904, US-A06, Q-088; while `features.settingsEdit` is on). The fields follow the
 * setting's shape (`settingEdit.ts`): a number with its allowed range, a switch, one field per member of a group, two
 * clock fields, or the wave sizes as numbers separated by commas. "Reset to default" fills the fields with the default;
 * Save sends it with the reason (VAL-18) to `admin.settings.update`, which checks it again and logs it.
 */
import { api } from '@convex/_generated/api';
import { useMutation } from 'convex/react';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Button, Input, SwitchRow, TimeField, useLanguage, useToast } from '@/components';
import { intlLocale } from '@/lib/language';

import { ReasonSheet } from './ReasonSheet';
import type { SettingsData } from './SettingsScreen';
import { draftOf, editShape, valueOf, VALUE, type Draft, type EditShape } from './settingEdit';

type Row = SettingsData['rows'][number];

export function SettingEditor({ row, onClose }: { row: Row; onClose: () => void }) {
  const shape = editShape(row.key, row.value);
  return shape ? <Editor row={row} shape={shape} onClose={onClose} /> : null;
}

function Editor({ row, shape, onClose }: { row: Row; shape: EditShape; onClose: () => void }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const toast = useToast();
  const update = useMutation(api.admin.settings.update);
  const [draft, setDraft] = useState<Draft>(() => draftOf(shape, row.value));
  const built = valueOf(shape, draft, row.value);
  const badFields = built.ok ? [] : built.fields;
  const label = t(`admin.setting.${row.key}`);
  const number = (n: number) => new Intl.NumberFormat(intlLocale(language)).format(n);
  const range = row.range ? t('admin.settingsRange', { min: number(row.range.min), max: number(row.range.max) }) : null;
  const set = (field: string) => (value: string | boolean) => setDraft((current) => ({ ...current, [field]: value }));
  const errorFor = (field: string) => (badFields.includes(field) ? t('admin.settingsBadValue') : undefined);
  const resetShown = row.state !== 'default' && editShape(row.key, row.defaultValue) !== null;

  const numberField = (field: string, fieldLabel: string, list = false) => (
    <Input
      key={field}
      label={fieldLabel}
      value={String(draft[field] ?? '')}
      onChangeText={set(field)}
      {...(list
        ? { helper: [t('admin.settingsListHelper'), range].filter(Boolean).join(' · ') }
        : range
          ? { helper: range }
          : {})}
      {...(errorFor(field) ? { error: errorFor(field) } : {})}
      keyboardType={list ? 'default' : 'number-pad'}
      inputMode={list ? 'text' : 'numeric'}
    />
  );

  let fields;
  switch (shape.kind) {
    case 'number':
      fields = numberField(VALUE, label);
      break;
    case 'list':
      fields = numberField(VALUE, label, true);
      break;
    case 'switch':
      fields = <SwitchRow label={label} value={draft[VALUE] === true} onChange={set(VALUE)} />;
      break;
    case 'numbers':
      fields = shape.fields.map((field) => numberField(field, field));
      break;
    case 'switches':
      fields = shape.fields.map((field) => (
        <SwitchRow key={field} label={field} value={draft[field] === true} onChange={set(field)} />
      ));
      break;
    case 'clocks':
      fields = shape.fields.map((field) => (
        <TimeField
          key={field}
          label={field}
          value={String(draft[field] ?? '')}
          onChange={set(field)}
          {...(errorFor(field) ? { error: errorFor(field) } : {})}
        />
      ));
      break;
  }

  return (
    <ReasonSheet
      open
      title={label}
      confirmLabel={t('common.save')}
      reasonLabel={t('admin.settingsReason')}
      onClose={onClose}
      ready={built.ok}
      {...(row.medical ? { note: t('admin.settingsMedicalOnly') } : {})}
      onConfirm={async (reason) => {
        if (!built.ok) return;
        await update({ key: row.key, value: built.value, reason });
        toast.show(t('admin.settingsSaved'));
        onClose();
      }}
    >
      <View className="gap-s3">
        {fields}
        {resetShown ? (
          <Button
            label={t('admin.settingsReset')}
            variant="secondary"
            size="sm"
            onPress={() => setDraft(draftOf(shape, row.defaultValue))}
          />
        ) : null}
      </View>
    </ReasonSheet>
  );
}
