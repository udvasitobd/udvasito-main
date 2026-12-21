/**
 * "All bags arranged" / "No longer needed" — asks first (`request.closeConfirm`), then `requests.close`. The family on
 * SCR-M03, the volunteer who claimed the request or an admin on SCR-V03 (specs §6.3).
 */
import { api } from '@convex/_generated/api';
import type { Id } from '@convex/_generated/dataModel';
import { useMutation } from 'convex/react';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Banner, Button, Dialog, Text, useLanguage } from '@/components';
import { errorMessage, errorText } from '@/lib/errors';

export type CloseReason = 'fulfilled' | 'not_needed';

export function CloseDialog({
  reason,
  requestId,
  onClose,
}: {
  reason: CloseReason | null;
  requestId: Id<'requests'>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const language = useLanguage();
  const close = useMutation(api.requests.close);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const label = reason === 'not_needed' ? t('request.notNeeded') : t('request.markFulfilled');

  const confirm = async () => {
    if (!reason) return;
    setBusy(true);
    setFailure(null);
    try {
      await close({ requestId, reason });
      onClose();
    } catch (error) {
      setFailure(errorText(errorMessage(error), t, language));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={reason !== null}
      onClose={onClose}
      title={label}
      footer={
        <View className="gap-s2">
          <Button label={t('alert.confirm')} onPress={() => void confirm()} loading={busy} block />
          <Button label={t('common.cancel')} variant="ghost" onPress={onClose} block />
        </View>
      }
    >
      <View className="gap-s4">
        <Text>{t('request.closeConfirm')}</Text>
        {failure ? <Banner kind="error" text={failure} /> : null}
      </View>
    </Dialog>
  );
}
