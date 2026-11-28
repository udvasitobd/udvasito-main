/**
 * SCR-D01 "Paused" sheet (specs SCR-D01, VAL-20, Q-034): 1 week, 1 month or until a date (tomorrow … 180 days). The
 * result shows as `donor.paused` before the donor confirms; `onPause` gets the last day ("YYYY-MM-DD", Dhaka).
 */
import { pauseUntilDate } from '@convex/rules/availability';
import { addDays } from '@convex/rules/time';
import { checkPauseUntil, PAUSE_MAX_DAYS } from '@convex/rules/validation';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Button, ChoiceGroup, DateField, Sheet, Text, useLanguage } from '@/components';
import { formatCalendarDate, todayInDhaka } from '@/lib/dates';

type Length = 'week' | 'month' | 'date';

export function PauseSheet({
  open,
  current,
  onClose,
  onPause,
}: {
  open: boolean;
  /** The day the current pause runs until, if paused. */
  current: string | null;
  onClose: () => void;
  onPause: (until: string) => Promise<void>;
}) {
  const { t } = useTranslation();
  const language = useLanguage();
  const today = todayInDhaka();
  const [length, setLength] = useState<Length>(current ? 'date' : 'week');
  const [date, setDate] = useState(current ?? '');
  const [busy, setBusy] = useState(false);

  const until = length === 'date' ? date : pauseUntilDate(length, today);
  const checked = checkPauseUntil(until, today);
  const dateError = length === 'date' && date !== '' && !checked.ok ? t('validation.VAL-20.invalid') : undefined;

  const confirm = async () => {
    if (!checked.ok) return;
    setBusy(true);
    try {
      await onPause(checked.value);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('donor.pauseSheet.title')}
      footer={
        <View className="gap-s2">
          <Button
            label={t('donor.pauseSheet.confirm')}
            block
            loading={busy}
            disabled={!checked.ok}
            onPress={() => void confirm()}
          />
          <Button label={t('common.cancel')} variant="ghost" block onPress={onClose} />
        </View>
      }
    >
      <View className="gap-s4">
        <ChoiceGroup<Length>
          label={t('donor.pauseSheet.title')}
          labelHidden
          layout="column"
          value={length}
          options={[
            { value: 'week', label: t('donor.pauseSheet.week') },
            { value: 'month', label: t('donor.pauseSheet.month') },
            { value: 'date', label: t('donor.pauseSheet.untilDate') },
          ]}
          onChange={setLength}
        />
        {length === 'date' ? (
          <DateField
            label={t('donor.pauseSheet.date')}
            value={date}
            onChange={setDate}
            min={addDays(today, 1)}
            max={addDays(today, PAUSE_MAX_DAYS)}
            initial={addDays(today, 7)}
            error={dateError}
          />
        ) : null}
        {checked.ok ? (
          <Text variant="bodyStrong" accessibilityLiveRegion="polite">
            {t('donor.paused', { date: formatCalendarDate(checked.value, language) })}
          </Text>
        ) : null}
      </View>
    </Sheet>
  );
}
