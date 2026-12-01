/**
 * The hospital slip (F-209, US-R13, Q-081) while `features.slips` is on: waiting for a volunteer's check, or why it
 * couldn't be verified; with none waiting and until it is verified, "Take a photo" / "Choose a photo" (the web: a
 * file, or the phone's camera through the browser). Verified, closed or read-only: no panel (the server sends none;
 * the badge at the top says verified). This panel and the photo code load only when needed (MyRequestView).
 */
import { api } from '@convex/_generated/api';
import { useMutation } from 'convex/react';
import { useState } from 'react';
import { Platform, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Banner, Button, Text, useLanguage } from '@/components';
import type { OwnerView } from '@/features/requests/MyRequestView';
import { errorText } from '@/lib/errors';

export function SlipPanel({ view }: { view: OwnerView }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const generateUploadUrl = useMutation(api.requests.generateSlipUploadUrl);
  const attach = useMutation(api.requests.attachSlip);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const { slip } = view;
  if (!slip) return null;
  const send = async (source: 'camera' | 'library') => {
    setBusy(true);
    setFailure(null);
    try {
      const { sendSlip } = await import('@/features/slips/photo');
      const message = await sendSlip(source, view.request.requestId, { generateUploadUrl, attach });
      if (message) setFailure(errorText(message, t, language));
    } catch {
      setFailure(t('slips.notSent'));
    } finally {
      setBusy(false);
    }
  };
  const adding = slip.canAttach;
  return (
    <View className="gap-s3">
      {slip.status === 'pending' ? <Banner kind="info" text={t('slips.pending')} /> : null}
      {slip.status === 'rejected' ? (
        <Banner kind="warning" text={t('slips.rejected', { reason: slip.reason ?? '' })} />
      ) : null}
      {adding ? (
        <View className="gap-s3 rounded-md border border-line bg-app p-s4">
          <Text variant="bodyStrong">{t('request.slip')}</Text>
          <Text variant="small" tone="muted">
            {t('slips.private')}
          </Text>
          {Platform.OS === 'web' ? null : (
            <Button label={t('slips.takePhoto')} loading={busy} onPress={() => void send('camera')} block />
          )}
          <Button
            label={t('slips.choosePhoto')}
            variant="secondary"
            disabled={busy}
            loading={busy && Platform.OS === 'web'}
            onPress={() => void send('library')}
            block
          />
          {failure ? <Banner kind="error" text={failure} /> : null}
        </View>
      ) : null}
    </View>
  );
}
