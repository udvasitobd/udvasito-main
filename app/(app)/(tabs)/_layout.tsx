/**
 * Tabs of the signed-in area (specs §1.4.1). Home, Requests, Donate, Volunteer (volunteers and admins), Admin
 * (admins only; People until the dashboard exists — Q-040) and More. A tab someone may not use gets `href: null`,
 * which hides it. The gate wraps each tab's screen (`gateScreens`), never this navigator: unmounting it would lose the
 * open tab (Gate.tsx).
 * Donate carries a badge with the number of alerts waiting for an answer.
 */
import { api } from '@convex/_generated/api';
import { useConvexAuth, useQueries, type RequestForQueries } from 'convex/react';
import type { FunctionReturnType } from 'convex/server';
import { Tabs } from 'expo-router/tabs';
import { useMemo } from 'react';
import { useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';

import { gateScreens, useMe } from '@/features/account/Gate';
import { TabBar } from '@/features/navigation/TabBar';
import { useReduceMotion } from '@/lib/motion';
import { breakpoints, colors } from '@/theme/tokens';

const GATE = gateScreens('(app)');
type Inbox = FunctionReturnType<typeof api.responses.inbox>;

/**
 * The role and the Donate badge, read without throwing: this navigator is mounted before the gate has checked the
 * account (a signed-out visitor is still on the way to sign-in), so an error here only means "nothing to show yet".
 */
function useTabState() {
  const { isAuthenticated } = useConvexAuth();
  const { me } = useMe(isAuthenticated);
  const ready = !!me?.profile;
  const queries = useMemo(() => {
    const request: RequestForQueries = {};
    if (ready) request.inbox = { query: api.responses.inbox, args: {} };
    return request;
  }, [ready]);
  const inbox = useQueries(queries).inbox as Inbox | Error | undefined;
  const waiting = inbox && !(inbox instanceof Error) ? inbox.needsAnswer.length : 0;
  return { ready, role: me?.profile?.role, waiting };
}

export default function TabsLayout() {
  const { t } = useTranslation();
  const sidebar = useWindowDimensions().width >= breakpoints.lg;
  const { ready, role, waiting } = useTabState();
  const still = useReduceMotion();
  const admin = role === 'admin' || role === 'superadmin';
  const volunteer = admin || role === 'volunteer';
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarPosition: sidebar ? 'left' : 'bottom',
        sceneStyle: { backgroundColor: colors.bg.app },
        // A short slide between tabs; none with "reduce motion".
        animation: still ? 'none' : 'shift',
      }}
      // No tab bar until the account is read: a visitor the gate sends elsewhere never sees one.
      tabBar={(props) => (ready ? <TabBar {...props} sidebar={sidebar} /> : null)}
      screenLayout={GATE}
    >
      <Tabs.Screen name="home" options={{ title: t('tabs.home') }} />
      <Tabs.Screen name="requests" options={{ title: t('tabs.requests') }} />
      <Tabs.Screen
        name="donor"
        options={{ title: t('tabs.donate'), ...(waiting > 0 ? { tabBarBadge: waiting } : {}) }}
      />
      <Tabs.Screen name="volunteer" options={{ title: t('tabs.volunteer'), ...(volunteer ? {} : { href: null }) }} />
      <Tabs.Screen name="admin" options={{ title: t('tabs.admin'), ...(admin ? {} : { href: null }) }} />
      <Tabs.Screen name="more" options={{ title: t('tabs.more') }} />
    </Tabs>
  );
}
