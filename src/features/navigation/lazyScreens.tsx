/**
 * Screens most members never open, or open once — the admin and volunteer areas, "Privacy & my data" and the alert
 * guide — load on demand on the web, so the first load stays inside the specs §7.1 budget (initial web shell ≤ 600 KB
 * gzip; "admin code lazy-loaded"). Metro turns each `import()` into its own web chunk; on Android it is in the bundle
 * as usual and resolves at once. The emergency path (Home, Request blood, My request, an alert) is never lazy.
 *
 * While a chunk loads, the screen shows the same skeleton as the gates. A chunk that fails (offline) reaches the
 * route's error boundary; the next try (its "Try again") loads the chunk again instead of repeating the failure.
 */
import { lazy, Suspense, type ComponentType, type LazyExoticComponent } from 'react';

import { LoadingScreen } from '@/features/account/Gate';

export function lazyScreen<P extends object>(load: () => Promise<ComponentType<P>>): ComponentType<P> {
  let Loaded: LazyExoticComponent<ComponentType<P>>;
  const prepare = () => {
    Loaded = lazy(() =>
      load().then(
        (component) => ({ default: component }),
        (error: unknown) => {
          prepare();
          throw error;
        },
      ),
    );
  };
  prepare();
  function LazyScreen(props: P) {
    const Screen = Loaded;
    return (
      <Suspense fallback={<LoadingScreen />}>
        <Screen {...props} />
      </Suspense>
    );
  }
  return LazyScreen;
}

export const DashboardScreen = lazyScreen(() =>
  import('@/features/admin/DashboardScreen').then((m) => m.DashboardScreen),
);
export const PeopleScreen = lazyScreen(() => import('@/features/admin/PeopleScreen').then((m) => m.PeopleScreen));
export const PersonScreen = lazyScreen(() => import('@/features/admin/PersonScreen').then((m) => m.PersonScreen));
export const ModerationQueueScreen = lazyScreen(() =>
  import('@/features/admin/ModerationQueueScreen').then((m) => m.ModerationQueueScreen),
);
export const ModerationItemScreen = lazyScreen(() =>
  import('@/features/admin/ModerationItemScreen').then((m) => m.ModerationItemScreen),
);
export const AuditScreen = lazyScreen(() => import('@/features/admin/AuditScreen').then((m) => m.AuditScreen));
export const AiScreen = lazyScreen(() => import('@/features/admin/AiScreen').then((m) => m.AiScreen));
export const UsageScreen = lazyScreen(() => import('@/features/admin/UsageScreen').then((m) => m.UsageScreen));
export const DemoScreen = lazyScreen(() => import('@/features/admin/DemoScreen').then((m) => m.DemoScreen));
export const SettingsScreen = lazyScreen(() => import('@/features/admin/SettingsScreen').then((m) => m.SettingsScreen));
export const VolunteerScreen = lazyScreen(() =>
  import('@/features/volunteer/VolunteerScreen').then((m) => m.VolunteerScreen),
);
export const VolunteerRequestView = lazyScreen(() =>
  import('@/features/volunteer/VolunteerRequestView').then((m) => m.VolunteerRequestView),
);
export const ApplyScreen = lazyScreen(() => import('@/features/volunteer/ApplyScreen').then((m) => m.ApplyScreen));
export const AreasScreen = lazyScreen(() => import('@/features/volunteer/AreasScreen').then((m) => m.AreasScreen));
export const MyDataPanel = lazyScreen(() => import('@/features/account/MyData').then((m) => m.MyDataPanel));
export const AlertGuideScreen = lazyScreen(() => import('@/features/push/AlertGuide').then((m) => m.AlertGuideScreen));
