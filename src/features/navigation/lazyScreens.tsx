/**
 * Screens most members never open, or open once — the admin and volunteer areas, "Privacy & my data", the alert
 * guide and the donor form — load on demand on the web, so the first load stays inside the specs §7.1 budget
 * (initial web shell ≤ 600 KB gzip; "admin code lazy-loaded"). Metro turns each `import()` into its own web chunk;
 * on Android it is in the bundle as usual and resolves at once. The emergency path (Home, Request blood, My request,
 * an alert) is never lazy.
 *
 * The admin and volunteer screens also load the admin copy (`admin.*` keys, Q-071) at the same time, so it is not
 * part of the start-up language file either.
 *
 * While a chunk loads, the screen shows the same skeleton as the gates, and the web fonts wait until the screen is
 * showing (src/lib/pendingLoads.ts). A chunk that fails (offline) reaches the route's error boundary; the next try
 * (its "Try again") loads the chunk again instead of repeating the failure.
 */
import { lazy, Suspense, useEffect, type ComponentType, type LazyExoticComponent } from 'react';

import { SkeletonCard } from '@/components';
import { LoadingScreen } from '@/features/account/Gate';
import type { AreaValue } from '@/features/volunteer/applyForm';
import { loadCopyPart } from '@/lib/i18n';
import { beginLoad } from '@/lib/pendingLoads';

export function lazyScreen<P extends object>(load: () => Promise<ComponentType<P>>): ComponentType<P> {
  let Loaded: LazyExoticComponent<ComponentType<P>>;
  // Pending from the first ask for the chunk until the screen is on screen — or failed, or was left before then.
  let loading: (() => void) | undefined;
  const over = () => {
    loading?.();
    loading = undefined;
  };
  // How many of this screen are mounted (its skeleton counts), and whether its chunk has arrived: a screen left
  // before it showed ends the wait when both are true — so a quick leave-and-come-back keeps waiting for the chunk.
  let mounted = 0;
  let arrived = false;
  const prepare = () => {
    arrived = false;
    Loaded = lazy(() => {
      loading = beginLoad();
      return load().then(
        (component) => {
          arrived = true;
          if (mounted === 0) over();
          return { default: shownBy(component, over) };
        },
        (error: unknown) => {
          over();
          prepare();
          throw error;
        },
      );
    });
  };
  prepare();
  function LazyScreen(props: P) {
    const Screen = Loaded;
    useEffect(() => {
      mounted += 1;
      return () => {
        mounted -= 1;
        if (mounted === 0 && arrived) over();
      };
    }, []);
    return (
      <Suspense fallback={<LoadingScreen />}>
        <Screen {...props} />
      </Suspense>
    );
  }
  return LazyScreen;
}

/** `Screen`, calling `onShown` once it is on screen (its effects run only after React has shown it). */
function shownBy<P extends object>(Screen: ComponentType<P>, onShown: () => void): ComponentType<P> {
  function ShownScreen(props: P) {
    useEffect(onShown, []);
    return <Screen {...props} />;
  }
  return ShownScreen;
}

/**
 * A piece of a screen, as its own web chunk: one that two lazy screens show (Metro moves code that two lazy chunks
 * both import into `__common`, which loads at start-up), or a part of a start-up screen that is not needed at start-up
 * (Settings' Profile). It loads on its own with a skeleton; a chunk that fails reaches the route's error boundary, and
 * the next try loads it again.
 */
function lazyPart<P extends object>(load: () => Promise<ComponentType<P>>): ComponentType<P> {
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
  function LazyPart(props: P) {
    const Part = Loaded;
    return (
      <Suspense fallback={<SkeletonCard />}>
        <Part {...props} />
      </Suspense>
    );
  }
  return LazyPart;
}

/** An admin or volunteer screen: its code and the admin copy load together. */
function staffScreen<P extends object>(load: () => Promise<ComponentType<P>>): ComponentType<P> {
  return lazyScreen(() => Promise.all([load(), loadCopyPart('admin')]).then(([component]) => component));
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
export const DirectoryScreen = staffScreen(() =>
  import('@/features/admin/DirectoryScreen').then((m) => m.DirectoryScreen),
);
export const FaqScreen = staffScreen(() => import('@/features/admin/FaqScreen').then((m) => m.FaqScreen));
export const VolunteerScreen = staffScreen(() =>
  import('@/features/volunteer/VolunteerScreen').then((m) => m.VolunteerScreen),
);
export const VolunteerRequestView = staffScreen(() =>
  import('@/features/volunteer/VolunteerRequestView').then((m) => m.VolunteerRequestView),
);
export const ApplyScreen = staffScreen(() => import('@/features/volunteer/ApplyScreen').then((m) => m.ApplyScreen));
export const AreasScreen = staffScreen(() => import('@/features/volunteer/AreasScreen').then((m) => m.AreasScreen));
export const DrivesScreen = staffScreen(() => import('@/features/volunteer/DrivesScreen').then((m) => m.DrivesScreen));
export const DriveScreen = staffScreen(() => import('@/features/volunteer/DriveScreen').then((m) => m.DriveScreen));
export const VolunteerPostScreen = staffScreen(() =>
  import('@/features/volunteer/VolunteerPostScreen').then((m) => m.VolunteerPostScreen),
);
/** SCR-V06 (approved volunteers and admins); its copy is in the main language files, so no admin copy is needed. */
export const VerifyInPersonScreen = lazyScreen(() =>
  import('@/features/volunteer/VerifyInPersonScreen').then((m) => m.VerifyInPersonScreen),
);
export const SlipChecksScreen = staffScreen(() =>
  import('@/features/volunteer/SlipChecksScreen').then((m) => m.SlipChecksScreen),
);
/** The areas a volunteer covers, in the application (SCR-V01) and "Edit areas" (SCR-V02). */
const AnyAreaPicker = lazyPart(() =>
  import('@/features/volunteer/AreaPicker').then((m) => m.AreaPicker<AreaValue>),
);
export const AreaPicker = AnyAreaPicker as typeof import('@/features/volunteer/AreaPicker').AreaPicker;
/** The slip check, in Slip checks (SCR-V04) and a volunteer's request view (SCR-V03). */
export const SlipReview = lazyPart(() => import('@/features/volunteer/SlipReview').then((m) => m.SlipReview));
/** SCR-M06's Profile section (Q-086). */
export const ProfileSection = lazyPart(() => import('@/features/account/ProfileSection').then((m) => m.ProfileSection));
/** SCR-M09's body: opened from a notification days after the request. */
export const OutcomeView = lazyPart(() => import('@/features/requests/OutcomeView').then((m) => m.OutcomeView));
/** SCR-O06 (gate G6): a paused or leaving account only. */
export const AccountStatusScreen = lazyScreen(() =>
  import('@/features/account/AccountStatusScreen').then((m) => m.AccountStatusScreen),
);
export const MyDataPanel = lazyScreen(() => import('@/features/account/MyData').then((m) => m.MyDataPanel));
export const AlertGuideScreen = lazyScreen(() => import('@/features/push/AlertGuide').then((m) => m.AlertGuideScreen));
/** SCR-D02 — filled in once, then opened again only to change the donor details. */
export const DonorSetupScreen = lazyScreen(() =>
  import('@/features/donor/DonorSetupScreen').then((m) => m.DonorSetupScreen),
);
export const DonorHistoryScreen = lazyScreen(() =>
  import('@/features/donor/DonorHistoryScreen').then((m) => m.DonorHistoryScreen),
);
/** SCR-D05 (Q-087). */
export const DonorSettingsScreen = lazyScreen(() =>
  import('@/features/donor/DonorSettingsScreen').then((m) => m.DonorSettingsScreen),
);
/** SCR-P03 and SCR-P04, with their own copy (Q-099). */
export const LearnScreen = lazyScreen(() =>
  Promise.all([import('@/features/public/LearnScreen'), loadCopyPart('info')]).then(([m]) => m.LearnScreen),
);
/** SCR-M08, with its own copy (Q-101). */
export const AssistantScreen = lazyScreen(() =>
  Promise.all([import('@/features/assistant/AssistantScreen'), loadCopyPart('info')]).then(([m]) => m.AssistantScreen),
);
export const AboutScreen = lazyScreen(() => import('@/features/public/AboutScreen').then((m) => m.AboutScreen));
export const DownloadScreen = lazyScreen(() =>
  import('@/features/public/DownloadScreen').then((m) => m.DownloadScreen),
);
export const SharedRequestScreen = lazyScreen(() =>
  import('@/features/public/SharedRequestScreen').then((m) => m.SharedRequestScreen),
);
export const HelpScreen = lazyScreen(() => import('@/features/public/HelpScreen').then((m) => m.HelpScreen));
export const ReportLinkScreen = lazyScreen(() =>
  import('@/features/safety/ReportLinkScreen').then((m) => m.ReportLinkScreen),
);
export const ShareScreen = lazyScreen(() => import('@/features/requests/ShareScreen').then((m) => m.ShareScreen));

/** A map screen: its code (one chunk for both) and the map copy load together. */
const mapScreen = (pick: (m: typeof import('@/features/map/screens')) => ComponentType) =>
  lazyScreen(() => Promise.all([import('@/features/map/screens'), loadCopyPart('map')]).then(([m]) => pick(m)));
/** SCR-M11 and SCR-D08 (Q-096). */
export const RequestMapScreen = mapScreen((m) => m.RequestMapScreen);
export const DonorMapScreen = mapScreen((m) => m.DonorMapScreen);
