/**
 * SCR-M07 · Privacy & my data (F-603, story D07, Q-049): **Who has my number** (every reveal — first name, role,
 * the request's date and hospital, until when; never a number), **Download my data** (a JSON file of the person's own
 * data, the link works 24 hours, 2 a day) and **Delete my account** (what goes and what stays, then typing `DELETE` /
 * `মুছুন`; the gate then opens SCR-O06, where the deletion can be cancelled for S-27 days).
 */
import { api } from '@convex/_generated/api';
import { checkDeleteWord } from '@convex/rules/validation';
import type { FunctionReturnType } from 'convex/server';
import { useState } from 'react';
import { Linking, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Banner, Button, Chip, Input, Sheet, SkeletonCard, Text, useLanguage } from '@/components';
import { Clock, Download, FileText, Trash2 } from '@/components/icons';
import { formatDhakaDate, formatDhakaDateTime } from '@/lib/dates';
import { errorMessage, errorText } from '@/lib/errors';
import { colors } from '@/theme/tokens';

export type NumberHolder = FunctionReturnType<typeof api.profiles.whoHasMyNumber>[number];
export type MyDataHandlers = {
  download: () => Promise<{ url: string; expiresAt: number }>;
  /** Resolves when the account is being deleted (the gate then moves on); throws a Convex error to show it. */
  requestDeletion: (confirmWord: string) => Promise<void>;
};

const ROLE_KEY = {
  requester: 'contact.role.requester',
  donor: 'contact.role.donor',
  volunteer: 'contact.role.volunteer',
  admin: 'roles.admin',
} as const;

function HolderRow({ holder }: { holder: NumberHolder }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const request =
    holder.requestDate === null
      ? t('myData.noRequest')
      : t('myData.forRequest', {
          date: formatDhakaDate(holder.requestDate, language),
          hospital: holder.hospitalName?.[language] ?? '',
        });
  return (
    <View className="gap-s2 rounded-md border border-line bg-app p-s4">
      <View className="flex-row flex-wrap items-center gap-s2">
        {holder.viewerFirstName ? <Text variant="bodyStrong">{holder.viewerFirstName}</Text> : null}
        <Chip label={t(ROLE_KEY[holder.viewerRole])} tone="info" />
      </View>
      <Text variant="small">{request}</Text>
      <View className="flex-row items-center gap-s2">
        <Clock size={16} color={colors.text.muted} aria-hidden />
        <Text variant="small" tone="muted">
          {t('myData.until', { date: formatDhakaDate(holder.until, language) })}
        </Text>
      </View>
    </View>
  );
}

function DeleteSheet({
  open,
  onClose,
  requestDeletion,
}: {
  open: boolean;
  onClose: () => void;
  requestDeletion: MyDataHandlers['requestDeletion'];
}) {
  const { t } = useTranslation();
  const language = useLanguage();
  const [word, setWord] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const ready = checkDeleteWord(word).ok;

  const close = () => {
    setWord('');
    setError(null);
    onClose();
  };

  const confirm = async () => {
    const checked = checkDeleteWord(word);
    if (!checked.ok) {
      setError(t(checked.error.messageKey));
      return;
    }
    setBusy(true);
    try {
      await requestDeletion(checked.value);
    } catch (e) {
      setError(errorText(errorMessage(e), t, language));
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={close}
      title={t('myData.delete')}
      footer={
        <Button
          label={t('myData.delete')}
          icon={Trash2}
          variant="danger"
          block
          loading={busy}
          disabled={!ready}
          onPress={() => void confirm()}
        />
      }
    >
      <View className="gap-s4">
        <Text>{t('myData.deleteBody')}</Text>
        <Input
          label={t('myData.typeToConfirm')}
          value={word}
          onChangeText={(text) => {
            setWord(text);
            setError(null);
          }}
          autoCapitalize="characters"
          autoCorrect={false}
          autoComplete="off"
          maxLength={10}
          error={error ?? undefined}
        />
      </View>
    </Sheet>
  );
}

/** The three sections, with no Convex calls of their own (`holders` undefined = still loading). */
export function MyDataPanel({ holders, handlers }: { holders: NumberHolder[] | undefined; handlers: MyDataHandlers }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const [file, setFile] = useState<{ url: string; expiresAt: number } | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const download = async () => {
    setDownloading(true);
    setDownloadError(null);
    try {
      setFile(await handlers.download());
    } catch (error) {
      const message = errorMessage(error);
      setDownloadError(
        message.code === 'ERR_RATE_LIMITED' ? t('myData.downloadLimit') : errorText(message, t, language),
      );
    } finally {
      setDownloading(false);
    }
  };

  return (
    <View className="gap-s8">
      <View className="gap-s3">
        <Text variant="heading" accessibilityRole="header">
          {t('myData.who')}
        </Text>
        {holders === undefined ? <SkeletonCard /> : null}
        {holders !== undefined && holders.length === 0 ? <Text tone="muted">{t('myData.whoEmpty')}</Text> : null}
        {holders?.map((holder) => (
          <HolderRow key={holder.revealId} holder={holder} />
        ))}
      </View>

      <View className="gap-s3">
        <Text variant="heading" accessibilityRole="header">
          {t('myData.download')}
        </Text>
        <Text>{t('myData.downloadBody')}</Text>
        {downloadError ? <Banner kind="error" text={downloadError} /> : null}
        {file ? (
          <>
            <Banner
              kind="success"
              text={t('myData.downloadReady', { time: formatDhakaDateTime(file.expiresAt, language) })}
            />
            <Button label={t('myData.openFile')} icon={FileText} block onPress={() => void Linking.openURL(file.url)} />
          </>
        ) : (
          <Button
            label={t('myData.download')}
            icon={Download}
            variant="secondary"
            block
            loading={downloading}
            onPress={() => void download()}
          />
        )}
      </View>

      <View className="gap-s3">
        <Text variant="heading" accessibilityRole="header">
          {t('myData.delete')}
        </Text>
        <Text>{t('myData.deleteBody')}</Text>
        <Button label={t('myData.delete')} icon={Trash2} variant="danger" block onPress={() => setDeleting(true)} />
      </View>

      <DeleteSheet open={deleting} onClose={() => setDeleting(false)} requestDeletion={handlers.requestDeletion} />
    </View>
  );
}
