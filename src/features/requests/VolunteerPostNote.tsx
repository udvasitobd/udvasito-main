/**
 * "Posted by a volunteer from a public post" with an info icon (Q-080) — on every view of a request a volunteer posted
 * for a family (SCR-V05): the donor's alert, SCR-M03, the board and SCR-V03, and `/r/<slug>`, also after a takeover.
 */
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components';
import { Info } from '@/components/icons';
import { colors } from '@/theme/tokens';

export function VolunteerPostNote() {
  const { t } = useTranslation();
  return (
    <View className="flex-row items-center gap-s2">
      <Info size={18} color={colors.text.muted} aria-hidden />
      <Text variant="small" tone="muted" className="flex-1">
        {t('volunteerPost.label')}
      </Text>
    </View>
  );
}
