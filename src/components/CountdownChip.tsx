/**
 * CMP-CountdownChip (specs §1.3): "Next search in 3:40" — the time updates every second; a screen reader hears it
 * only when the minute changes (a hidden polite live region with the time to the minute). Words carry the meaning.
 */
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { clockText, spokenClockText } from '@/lib/countdown';
import { toBanglaDigits } from '@/lib/dates';

import { Chip } from './Chip';
import { Clock } from './icons';
import { Text, useLanguage } from './Text';

type CountdownChipProps = {
  /** When the countdown reaches 0:00 (a timestamp). */
  until: number;
  /** A copy key with a `{{time}}` placeholder. */
  labelKey: 'request.nextWaveIn' | 'request.volunteerIn';
};

export function CountdownChip({ until, labelKey }: CountdownChipProps) {
  const { t } = useTranslation();
  const language = useLanguage();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const digits = (text: string) => (language === 'bn' ? toBanglaDigits(text) : text);
  const left = until - now;
  return (
    <View>
      <View aria-hidden importantForAccessibility="no-hide-descendants">
        <Chip label={t(labelKey, { time: digits(clockText(left)) })} tone="info" icon={Clock} />
      </View>
      <Text style={styles.hidden} accessibilityLiveRegion="polite" aria-live="polite">
        {t(labelKey, { time: digits(spokenClockText(left)) })}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  // Read by screen readers, never seen (the visible chip above is hidden from them instead).
  hidden: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 },
});
