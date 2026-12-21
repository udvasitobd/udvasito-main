/** The outbox state line (F-207): shown while something is being sent and the connection is down. */
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useConnected } from '@/lib/connection';
import { colors } from '@/theme/tokens';

import { WifiOff } from './icons';
import { Text } from './Text';

export function WaitingForNetwork({ active }: { active: boolean }) {
  const { t } = useTranslation();
  const connected = useConnected();
  if (!active || connected) return null;
  return (
    <View accessibilityLiveRegion="polite" className="flex-row items-center justify-center gap-s2">
      <WifiOff size={18} color={colors.status.warning} aria-hidden />
      <Text variant="small" tone="warning">
        {t('common.waitingNetwork')}
      </Text>
    </View>
  );
}
