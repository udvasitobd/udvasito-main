import { GatedStack } from '@/features/account/Gate';
import { useOutboxRunner } from '@/features/outbox/useOutboxRunner';
import { usePushRegistration } from '@/features/push/usePush';

/**
 * Signed-in routes (the tab bar lives in `(tabs)`). Once per signed-in session: push alerts are registered and the
 * outbox sends what is still waiting.
 */
export default function AppLayout() {
  usePushRegistration();
  useOutboxRunner();
  return <GatedStack group="(app)" />;
}
