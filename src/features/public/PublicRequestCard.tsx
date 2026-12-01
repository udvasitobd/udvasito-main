/**
 * The anonymised request shown on a shared link (SCR-P02) and on "I can help" from one (`/help/<slug>`, Q-077): group,
 * component, dengue, status, the hospital (or only the thana), needed-by and the bags. **No names, no numbers.**
 */
import type { PublicFacts } from '@convex/_lib/sharedLinks';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Chip, Text, UnitsBar, useLanguage } from '@/components';
import { Droplet } from '@/components/icons';
import { componentWords, deadlineWords, groupWords } from '@/features/alerts/words';
import { statusChip } from '@/features/requests/status';
import { VolunteerPostNote } from '@/features/requests/VolunteerPostNote';
import { useNow } from '@/lib/useNow';

const MINUTE_MS = 60 * 1000;

export function PublicRequestCard({ facts }: { facts: PublicFacts }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const now = useNow(MINUTE_MS);
  const closed = facts.status === 'closed';
  const status = statusChip(facts, t);
  const area = facts.areaName[language] || facts.areaName.en;
  const hospital = facts.hospitalName ? facts.hospitalName[language] || facts.hospitalName.en : '';
  const place = hospital || area;
  return (
    <View className="gap-s3">
      <View className="flex-row flex-wrap items-center gap-s2">
        <Chip label={groupWords(facts.bloodGroup, t)} tone="brand" />
        <Chip label={componentWords(facts.component, t)} />
        {facts.isDengue ? <Chip label={t('request.dengue')} tone="warning" icon={Droplet} /> : null}
        <Chip label={status.label} tone={status.tone} />
      </View>
      {facts.volunteerPosted ? <VolunteerPostNote /> : null}
      <View className="gap-s1">
        <Text variant="heading" accessibilityRole="header">
          {place}
        </Text>
        {hospital && area && area !== place ? <Text tone="muted">{area}</Text> : null}
        {closed ? null : <Text variant="bodyStrong">{deadlineWords(facts.neededBy, now, language, t)}</Text>}
      </View>
      <UnitsBar confirmed={facts.unitsConfirmed} needed={facts.unitsNeeded} />
    </View>
  );
}
