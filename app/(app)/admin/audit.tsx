/** SCR-A06 · Audit log · `/admin/audit` (`?actor=` shows one person's actions; Q-065). Gate: admins (G-admin). */
import { AuditScreen } from '@/features/navigation/lazyScreens';

export default function Audit() {
  return <AuditScreen />;
}
