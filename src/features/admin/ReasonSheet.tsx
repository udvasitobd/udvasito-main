/**
 * The sheet every admin decision goes through (SCR-A04 Reject, SCR-A05 role / status / reveal): optional extra
 * fields, a required reason (VAL-18, checked here and again on the server), and one confirm button. Server field
 * errors land on the reason or in a banner; the caller closes the sheet when `onConfirm` resolves.
 */
import { checkReason } from '@convex/rules/validation';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Banner, Button, Input, Sheet, Text } from '@/components';
import { errorMessage } from '@/lib/errors';

type Props = {
  open: boolean;
  title: string;
  confirmLabel: string;
  onClose: () => void;
  /** Resolves when done; throws a Convex error to show it. */
  onConfirm: (reason: string) => Promise<void>;
  note?: string;
  danger?: boolean;
  /** False while an extra field above the reason still needs a choice. */
  ready?: boolean;
  /** The reason field's label (default `admin.reason`). */
  reasonLabel?: string;
  children?: ReactNode;
};

export function ReasonSheet({
  open,
  title,
  confirmLabel,
  onClose,
  onConfirm,
  note,
  danger,
  ready = true,
  reasonLabel,
  children,
}: Props) {
  const { t } = useTranslation();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const close = () => {
    setReason('');
    setError(null);
    setBanner(null);
    onClose();
  };

  const confirm = async () => {
    const checked = checkReason(reason);
    setBanner(null);
    if (!checked.ok) {
      setError(t(checked.error.messageKey));
      return;
    }
    setBusy(true);
    try {
      await onConfirm(checked.value);
      setReason('');
      setError(null);
    } catch (e) {
      const message = errorMessage(e);
      const field = (e as { data?: { field?: string } }).data?.field;
      if (field === 'reason') setError(t(message.key, message.params ?? {}));
      else setBanner(t(message.key, message.params ?? {}));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={close}
      title={title}
      footer={
        <Button
          label={confirmLabel}
          variant={danger ? 'danger' : 'primary'}
          block
          loading={busy}
          disabled={!ready}
          onPress={() => void confirm()}
        />
      }
    >
      <View className="gap-s4">
        {banner ? <Banner kind="error" text={banner} /> : null}
        {children}
        <Input
          label={reasonLabel ?? t('admin.reason')}
          value={reason}
          onChangeText={(text) => {
            setReason(text);
            setError(null);
          }}
          maxLength={200}
          counter
          multiline
          numberOfLines={3}
          error={error ?? undefined}
        />
        {note ? (
          <Text variant="small" tone="muted">
            {note}
          </Text>
        ) : null}
      </View>
    </Sheet>
  );
}
