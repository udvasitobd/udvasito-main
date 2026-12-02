/**
 * SCR-A10 · Rule settings · `/admin/settings` (specs §3 SCR-A10, §5.2; PRD F-904; story A06; Q-070, Q-088). Every
 * rule setting in the §5.2 order with the value logic uses now and its unit, whether it was changed (or is out of
 * range, so the default is used), the 🩺 marker, the allowed range, the PRD rule and the default. Phone numbers show
 * only as set / not set. While `features.settingsEdit` is on, a row the admin may change has **Change**
 * (`SettingEditor`); the others say why not (the developer's tool, the Practice area screen, 🩺 for a super-admin).
 * Gate: admins (G-admin).
 */
import { api } from '@convex/_generated/api';
import type { FunctionReturnType } from 'convex/server';
import { useQuery } from 'convex/react';
import { useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';

import { Banner, Button, Chip, Screen, SkeletonCard, Text, useLanguage } from '@/components';
import { formatDhakaDate } from '@/lib/dates';
import { intlLocale, type Language } from '@/lib/language';
import { breakpoints } from '@/theme/tokens';

import { SettingEditor } from './SettingEditor';
import { editShape } from './settingEdit';
import { settingLines, type Line, type Piece } from './settingsView';

export type SettingsData = FunctionReturnType<typeof api.admin.settings.list>;
type Row = SettingsData['rows'][number];
type Places = SettingsData['places'];

export function SettingsScreen() {
  const settings = useQuery(api.admin.settings.list, {});
  return settings === undefined ? <SettingsLoading /> : <SettingsView settings={settings} />;
}

function SettingsLoading() {
  const { t } = useTranslation();
  return (
    <Screen title={t('admin.settings')} wide>
      <SkeletonCard />
      <SkeletonCard />
    </Screen>
  );
}

export function SettingsView({ settings }: { settings: SettingsData }) {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const wide = width >= breakpoints.lg;
  const [editing, setEditing] = useState<Row['key'] | null>(null);
  // The row as it is now (a save updates the list while the dialog closes).
  const edited = settings.rows.find((row) => row.key === editing);
  return (
    <Screen title={t('admin.settings')} wide>
      <Text tone="muted">{t(settings.canEdit ? 'admin.settingsIntroEdit' : 'admin.settingsIntro')}</Text>
      <View className="rounded-md border border-line bg-app px-s4">
        {settings.rows.map((row, index) => (
          <SettingRow
            key={row.key}
            row={row}
            places={settings.places}
            wide={wide}
            last={index === settings.rows.length - 1}
            {...(settings.canEdit ? { onEdit: () => setEditing(row.key) } : {})}
          />
        ))}
      </View>
      {/* One editor per row: opening another row starts from that row's value. */}
      {edited ? <SettingEditor key={edited.key} row={edited} onClose={() => setEditing(null)} /> : null}
    </Screen>
  );
}

const LOCK_TEXT = {
  cli: 'admin.settingsCliOnly',
  practice: 'admin.settingsPracticeOnly',
  medical: 'admin.settingsMedicalOnly',
} as const;

/** While editing is on: **Change** for a row this admin may change, or why not. */
function EditControl({ row, onEdit }: { row: Row; onEdit: () => void }) {
  const { t } = useTranslation();
  if (row.lock !== null) {
    return (
      <Text variant="small" tone="muted">
        {t(LOCK_TEXT[row.lock])}
      </Text>
    );
  }
  if (editShape(row.key, row.value) === null) return null;
  return (
    <View className="flex-row">
      <Button
        label={t('admin.settingsEdit')}
        variant="secondary"
        size="sm"
        accessibilityLabel={`${t('admin.settingsEdit')}: ${t(`admin.setting.${row.key}`)}`}
        onPress={onEdit}
      />
    </View>
  );
}

function SettingRow({
  row,
  places,
  wide,
  last,
  onEdit,
}: {
  row: Row;
  places: Places;
  wide: boolean;
  last: boolean;
  onEdit?: () => void;
}) {
  const { t } = useTranslation();
  const language = useLanguage();
  const word = (line: Line) => lineText(line, places, language, t);
  const lines = settingLines(row.key, row.value, row.phone);
  const meta = [
    row.range
      ? t('admin.settingsRange', { min: number(row.range.min, language), max: number(row.range.max, language) })
      : null,
    t('admin.settingsRef', { ref: row.ref }),
    row.state === 'changed'
      ? t('admin.settingsDefault', { value: settingLines(row.key, row.defaultValue, null).map(word).join(' · ') })
      : null,
  ].filter((part): part is string => part !== null);

  return (
    <View className={`gap-s2 py-s3${last ? '' : ' border-b border-line'}`}>
      <View className={wide ? 'flex-row gap-s4' : 'gap-s2'}>
        <View className="gap-s1" style={wide ? LABEL_COLUMN : undefined}>
          <Text variant="bodyStrong">{t(`admin.setting.${row.key}`)}</Text>
          <Text variant="small" tone="muted" selectable>
            {row.key}
          </Text>
          {row.medical || row.state === 'changed' ? (
            <View className="flex-row flex-wrap gap-s2">
              {row.state === 'changed' ? <Chip label={t('admin.settingsChanged')} tone="info" /> : null}
              {row.medical ? <Chip label={t('admin.settingsMedical')} tone="warning" /> : null}
            </View>
          ) : null}
        </View>
        <View className={wide ? 'flex-1 gap-s1' : 'gap-s1'}>
          {lines.map((line) => (
            <Text key={line.field ?? row.key} selectable>
              {word(line)}
            </Text>
          ))}
          <Text variant="small" tone="muted">
            {meta.join(' · ')}
          </Text>
          {onEdit ? <EditControl row={row} onEdit={onEdit} /> : null}
        </View>
      </View>
      {row.state === 'invalid' ? <Banner kind="warning" text={t('admin.settingsInvalid')} /> : null}
    </View>
  );
}

/** Wide screens: the label column takes a fixed share, so the values line up from row to row. */
const LABEL_COLUMN = { width: '40%' } as const;

function number(n: number, language: Language): string {
  return new Intl.NumberFormat(intlLocale(language)).format(n);
}

function pieceText(piece: Piece, places: Places, language: Language, t: TFunction): string {
  switch (piece.kind) {
    case 'number':
      return piece.unit
        ? t(`admin.settingUnit.${piece.unit}`, { count: piece.n, value: number(piece.n, language) })
        : number(piece.n, language);
    case 'bool':
      return t(piece.on ? 'admin.settingsOn' : 'admin.settingsOff');
    case 'text':
      return piece.text;
    case 'date':
      return formatDhakaDate(piece.at, language);
    case 'place': {
      const place = places[piece.id];
      if (!place) return t('admin.settingsUnknownPlace');
      return language === 'bn' ? place.nameBn : place.nameEn;
    }
    case 'phone':
      return t(piece.set ? 'admin.settingsPhoneSet' : 'admin.settingsNotSet');
    case 'empty':
      return t('admin.settingsEmpty');
  }
}

/** One value line: a grouped setting's field by its code name, then the pieces (numbers " / ", words ", "). */
function lineText(line: Line, places: Places, language: Language, t: TFunction): string {
  const numbers = line.pieces.every((piece) => piece.kind === 'number');
  const value = line.pieces.map((piece) => pieceText(piece, places, language, t)).join(numbers ? ' / ' : ', ');
  return line.field ? `${line.field}: ${value}` : value;
}
