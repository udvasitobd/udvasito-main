/** Admin tab (specs §1.4.1, admins only): SCR-A01 Dashboard, with links to the other admin screens (Q-040). */
import { DashboardScreen } from '@/features/navigation/lazyScreens';

export default function AdminTab() {
  return <DashboardScreen root />;
}
