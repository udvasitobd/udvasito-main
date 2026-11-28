/**
 * The duty switch (SCR-V02 duty card, SCR-M01 volunteer card; F-702, story V09): flips at once, then follows the
 * server. While on duty it says since when ("since hh:mm", or the date when it began on another day).
 */
import { api } from '@convex/_generated/api';
import { useMutation } from 'convex/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { SwitchRow, useLanguage, useToast } from '@/components';
import { formatDhakaDeadline } from '@/lib/dates';
import { errorMessage } from '@/lib/errors';
import { useNow } from '@/lib/useNow';

const MINUTE = 60 * 1000;

export function DutySwitch({
  label,
  onDuty,
  onDutySince,
}: {
  label: string;
  onDuty: boolean;
  onDutySince: number | null;
}) {
  const { t } = useTranslation();
  const language = useLanguage();
  const toast = useToast();
  const now = useNow(MINUTE);
  const setOnDuty = useMutation(api.volunteers.setOnDuty);
  const [pending, setPending] = useState<boolean | null>(null);
  const value = pending ?? onDuty;

  const change = async (next: boolean) => {
    setPending(next);
    try {
      await setOnDuty({ onDuty: next });
    } catch (error) {
      const message = errorMessage(error);
      toast.show(t(message.key, message.params ?? {}));
    } finally {
      setPending(null);
    }
  };

  return (
    <SwitchRow
      label={label}
      value={value}
      onChange={(next) => void change(next)}
      helper={
        value && onDuty && onDutySince !== null
          ? t('volunteer.dutySince', { time: formatDhakaDeadline(onDutySince, now, language) })
          : undefined
      }
    />
  );
}
