/** SCR-A05 · Person · `/admin/people/[id]`. Gate: admins. An unknown or other-world id shows "not found". */
import type { Id } from '@convex/_generated/dataModel';
import { useLocalSearchParams } from 'expo-router';

import { PersonScreen } from '@/features/navigation/lazyScreens';

export default function Person() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <PersonScreen profileId={id as Id<'profiles'>} />;
}
