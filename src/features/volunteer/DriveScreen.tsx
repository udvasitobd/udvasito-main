/**
 * SCR-V08 · Drive QR code · `/volunteer/drives/[code]` (F-708, Q-078). An open drive shows a large QR code of its
 * link (drawn here by `src/lib/qr.ts` — no outside service sees the link), the link as text, the live sign-up count,
 * Share / Copy link and, on the web, Download QR code (an SVG file for posters). An ended drive shows the banner and
 * no QR code. Admins edit the name and institution, end or reopen the drive.
 */
import { api } from '@convex/_generated/api';
import { useMutation, useQuery } from 'convex/react';
import type { Href } from 'expo-router';
import { useMemo, useState } from 'react';
import { Platform, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { useTranslation } from 'react-i18next';

import { Banner, Button, Chip, Dialog, Screen, SkeletonCard, Text, useLanguage, useToast } from '@/components';
import { Copy, Download, Pencil, Share2 } from '@/components/icons';
import { errorMessage, errorText } from '@/lib/errors';
import { encodeQr, qrPath, qrSvg } from '@/lib/qr';
import { copyText, shareOrCopy } from '@/lib/share';

import { DriveSheet } from './DriveSheet';
import { useDriveAdmin, useSignupsText } from './DrivesScreen';

/** On screen the code is at least 240 dp (SCR-V08), a whole number of dp per module so its edges stay sharp. */
const QR_MIN = 240;
/** Light modules on each side — the standard's quiet zone. */
const QUIET = 4;
/** Always black on white, in light and dark mode: phone cameras read that best. */
const QR_DARK = '#000000';
const QR_LIGHT = '#FFFFFF';

const DRIVES = '/volunteer/drives' as Href;

export function DriveScreen({ code }: { code: string }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const toast = useToast();
  const drive = useQuery(api.campaigns.get, { code });
  const admin = useDriveAdmin();
  const signupsText = useSignupsText();
  const setActive = useMutation(api.campaigns.setActive);
  const [editing, setEditing] = useState(false);
  const [ending, setEnding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  if (drive === undefined) {
    return (
      <Screen title={t('admin.drives.title')} backHref={DRIVES}>
        <SkeletonCard />
        <SkeletonCard />
      </Screen>
    );
  }

  const share = async () => {
    const outcome = await shareOrCopy(t('admin.drives.shareText', { name: drive.name, link: drive.link }));
    if (outcome === 'copied') toast.show(t('common.copied'));
  };
  const copy = async () => {
    if (await copyText(drive.link)) toast.show(t('common.copied'));
  };
  const changeActive = async (active: boolean) => {
    setBusy(true);
    setFailure(null);
    try {
      await setActive({ campaignId: drive._id, active });
      setEnding(false);
      toast.show(t('admin.drives.saved'));
    } catch (error) {
      setFailure(errorText(errorMessage(error), t, language));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title={t('admin.drives.title')} backHref={DRIVES}>
      <View className="gap-s2">
        <View className="flex-row flex-wrap items-center gap-s3">
          <Text variant="title" className="flex-1">
            {drive.name}
          </Text>
          <Chip
            label={drive.active ? t('admin.drives.statusOpen') : t('admin.drives.statusEnded')}
            tone={drive.active ? 'success' : 'neutral'}
          />
        </View>
        {drive.institution ? <Text tone="muted">{drive.institution}</Text> : null}
      </View>

      {drive.active ? (
        <View className="items-center gap-s3">
          <DriveQr link={drive.link} />
          <Text className="text-center">{t('admin.drives.scanHint')}</Text>
          <Text variant="small" tone="muted" className="text-center" selectable>
            {drive.link}
          </Text>
        </View>
      ) : (
        <Banner kind="info" text={t('admin.drives.ended')} />
      )}

      <Text variant="bodyStrong" accessibilityLiveRegion="polite" aria-live="polite">
        {signupsText(drive.signups)}
      </Text>

      {drive.active ? (
        <View className="gap-s2">
          <Button label={t('admin.drives.shareLink')} icon={Share2} block onPress={() => void share()} />
          <Button label={t('share.copyLink')} icon={Copy} variant="secondary" block onPress={() => void copy()} />
          {Platform.OS === 'web' ? (
            <Button
              label={t('admin.drives.download')}
              icon={Download}
              variant="secondary"
              block
              onPress={() => saveSvg(qrSvg(encodeQr(drive.link), QUIET), `udvasito-${drive.code.toLowerCase()}.svg`)}
            />
          ) : null}
        </View>
      ) : null}

      {admin ? (
        <View className="gap-s2">
          <Button label={t('admin.drives.edit')} icon={Pencil} variant="ghost" block onPress={() => setEditing(true)} />
          {drive.active ? (
            <Button
              label={t('admin.drives.end')}
              variant="danger"
              block
              onPress={() => {
                setFailure(null);
                setEnding(true);
              }}
            />
          ) : (
            <Button
              label={t('admin.drives.reopen')}
              variant="secondary"
              block
              loading={busy}
              onPress={() => void changeActive(true)}
            />
          )}
        </View>
      ) : null}
      {failure && !ending ? <Banner kind="error" text={failure} /> : null}

      {admin && editing ? <DriveSheet drive={drive} onClose={() => setEditing(false)} /> : null}
      {admin ? (
        <Dialog
          open={ending}
          onClose={() => setEnding(false)}
          title={t('admin.drives.end')}
          footer={
            <View className="gap-s2">
              <Button
                label={t('admin.drives.end')}
                variant="danger"
                block
                loading={busy}
                onPress={() => void changeActive(false)}
              />
              <Button label={t('common.cancel')} variant="ghost" block onPress={() => setEnding(false)} />
            </View>
          }
        >
          <View className="gap-s4">
            <Text>{t('admin.drives.endConfirm')}</Text>
            {failure ? <Banner kind="error" text={failure} /> : null}
          </View>
        </Dialog>
      ) : null}
    </Screen>
  );
}

/** The drive's QR code, black on white with its quiet zone, read out as `admin.drives.qrAlt`. */
function DriveQr({ link }: { link: string }) {
  const { t } = useTranslation();
  const { path, size } = useMemo(() => {
    const matrix = encodeQr(link);
    return { path: qrPath(matrix, QUIET), size: matrix.length + 2 * QUIET };
  }, [link]);
  // 240–270 dp for every drive link (versions 1–9), so it fits a 320 dp phone.
  const dp = Math.ceil(QR_MIN / size) * size;
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={t('admin.drives.qrAlt', { link })}
      className="overflow-hidden rounded-md border border-line"
    >
      <Svg width={dp} height={dp} viewBox={`0 0 ${size} ${size}`}>
        <Rect width={size} height={size} fill={QR_LIGHT} />
        <Path d={path} fill={QR_DARK} />
      </Svg>
    </View>
  );
}

/** Web only: hands the SVG to the browser as a download. */
function saveSvg(svg: string, fileName: string) {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  // Some browsers start the download a moment after the click.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
