/** SCR-A03 · Moderation item · `/admin/moderation/[id]`. Gate: admins. An unknown or other-world id shows "not found". */
import type { Id } from '@convex/_generated/dataModel';
import { useLocalSearchParams } from 'expo-router';

import { ModerationItemScreen } from '@/features/navigation/lazyScreens';

export default function ModerationItem() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ModerationItemScreen itemId={id as Id<'moderationItems'>} />;
}
