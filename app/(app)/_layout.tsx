import { GatedStack } from '@/features/account/Gate';
import { useOutboxRunner } from '@/features/outbox/useOutboxRunner';
import { usePushRegistration } from '@/features/push/usePush';

/**
 * Signed-in routes (the tab bar lives in `(tabs)`, which gates its own screens so it never unmounts). Once per
 * signed-in session: push alerts are registered and the outbox sends what is still waiting.
 */
const TABS = ['(tabs)'] as const;

export default function AppLayout() {
  usePushRegistration();
  useOutboxRunner();
  return <GatedStack group="(app)" navigators={TABS} />;
}
