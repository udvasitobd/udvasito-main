/**
 * Screens most members never open, or open once — the admin and volunteer areas, "Privacy & my data" and the alert
 * guide — load on demand on the web, so the first load stays inside the specs §7.1 budget (initial web shell ≤ 600 KB
 * gzip; "admin code lazy-loaded"). Metro turns each `import()` into its own web chunk; on Android it is in the bundle
 * as usual and resolves at once. The emergency path (Home, Request blood, My request, an alert) is never lazy.
 *
 * The admin and volunteer screens also load the admin copy (`admin.*` keys, Q-071) at the same time, so it is not
 * part of the start-up language file either.
 *
 * While a chunk loads, the screen shows the same skeleton as the gates. A chunk that fails (offline) reaches the
 * route's error boundary; the next try (its "Try again") loads the chunk again instead of repeating the failure.
 */
import { lazy, Suspense, type ComponentType, type LazyExoticComponent } from 'react';

import { LoadingScreen } from '@/features/account/Gate';
import { loadAdminCopy } from '@/lib/i18n';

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

/** An admin or volunteer screen: its code and the admin copy load together. */
function staffScreen<P extends object>(load: () => Promise<ComponentType<P>>): ComponentType<P> {
  return lazyScreen(() => Promise.all([load(), loadAdminCopy()]).then(([component]) => component));
}

export const DashboardScreen = staffScreen(() =>
  import('@/features/admin/DashboardScreen').then((m) => m.DashboardScreen),
);
export const PeopleScreen = staffScreen(() => import('@/features/admin/PeopleScreen').then((m) => m.PeopleScreen));
export const PersonScreen = staffScreen(() => import('@/features/admin/PersonScreen').then((m) => m.PersonScreen));
export const ModerationQueueScreen = staffScreen(() =>
  import('@/features/admin/ModerationQueueScreen').then((m) => m.ModerationQueueScreen),
);
export const ModerationItemScreen = staffScreen(() =>
  import('@/features/admin/ModerationItemScreen').then((m) => m.ModerationItemScreen),
);
export const AuditScreen = staffScreen(() => import('@/features/admin/AuditScreen').then((m) => m.AuditScreen));
export const AiScreen = staffScreen(() => import('@/features/admin/AiScreen').then((m) => m.AiScreen));
export const UsageScreen = staffScreen(() => import('@/features/admin/UsageScreen').then((m) => m.UsageScreen));
export const DemoScreen = staffScreen(() => import('@/features/admin/DemoScreen').then((m) => m.DemoScreen));
export const SettingsScreen = staffScreen(() =>
  import('@/features/admin/SettingsScreen').then((m) => m.SettingsScreen),
);
export const VolunteerScreen = staffScreen(() =>
  import('@/features/volunteer/VolunteerScreen').then((m) => m.VolunteerScreen),
);
export const VolunteerRequestView = staffScreen(() =>
  import('@/features/volunteer/VolunteerRequestView').then((m) => m.VolunteerRequestView),
);
export const ApplyScreen = staffScreen(() => import('@/features/volunteer/ApplyScreen').then((m) => m.ApplyScreen));
export const AreasScreen = staffScreen(() => import('@/features/volunteer/AreasScreen').then((m) => m.AreasScreen));
export const MyDataPanel = lazyScreen(() => import('@/features/account/MyData').then((m) => m.MyDataPanel));
export const AlertGuideScreen = lazyScreen(() => import('@/features/push/AlertGuide').then((m) => m.AlertGuideScreen));
export const AboutScreen = lazyScreen(() => import('@/features/public/AboutScreen').then((m) => m.AboutScreen));
export const DownloadScreen = lazyScreen(() =>
  import('@/features/public/DownloadScreen').then((m) => m.DownloadScreen),
);
