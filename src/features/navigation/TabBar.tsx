/**
 * The tab bar (specs §1.4.1): a bottom bar on phones and tablets, a left sidebar from 1024 px. Only tabs whose
 * screens exist are registered in `app/(app)/(tabs)/_layout.tsx` (specs §1.9); role tabs join when their screens do.
 * A tab's `tabBarBadge` shows as a count pill on its icon and is read out with the label. The icons are the app's
 * own (specs §1.3.4); the picked tab's icon fills in and a soft pill grows behind it — at once with "reduce motion".
 */
import type { BottomTabBarProps } from 'expo-router/tabs';
import { useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text, useLanguage } from '@/components';
import { AnimatedView } from '@/components/AnimatedView';
import {
  AdminIcon,
  DonateIcon,
  HomeIcon,
  MoreIcon,
  RequestsIcon,
  VolunteerIcon,
  type OwnIcon,
} from '@/components/ownIcons';
import { cn } from '@/lib/cn';
import { toBanglaDigits } from '@/lib/dates';
import { useReduceMotion, USE_NATIVE_DRIVER } from '@/lib/motion';
import { colors } from '@/theme/tokens';

/** Route name → icon (specs §1.4.1 icon column). */
const ICONS: Record<string, OwnIcon> = {
  home: HomeIcon,
  requests: RequestsIcon,
  donor: DonateIcon,
  volunteer: VolunteerIcon,
  admin: AdminIcon,
  more: MoreIcon,
};

/** The icon, its badge and — in the bottom bar — the pill that grows behind the picked tab's icon. */
function TabIcon({
  Icon,
  focused,
  color,
  sidebar,
  count,
}: {
  Icon: OwnIcon;
  focused: boolean;
  color: string;
  sidebar: boolean;
  count: string | null;
}) {
  const still = useReduceMotion();
  const [on] = useState(() => new Animated.Value(focused ? 1 : 0));
  useEffect(() => {
    if (still) {
      on.setValue(focused ? 1 : 0);
      return;
    }
    const move = Animated.spring(on, {
      toValue: focused ? 1 : 0,
      friction: 7,
      tension: 140,
      useNativeDriver: USE_NATIVE_DRIVER,
    });
    move.start();
    return () => move.stop();
  }, [on, focused, still]);

  const pill = {
    opacity: on.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' }),
    transform: [{ scaleX: on.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1], extrapolate: 'clamp' }) }],
  };
  // A small hop as the tab is picked.
  const hop = {
    transform: [
      { scale: on.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 1.14, 1], extrapolate: 'clamp' }) },
    ],
  };
  return (
    <View aria-hidden className={cn('items-center justify-center', sidebar ? 'mr-s2' : 'h-8 w-14')}>
      {sidebar ? null : <AnimatedView className="absolute inset-0 rounded-pill bg-brand-primarySoft" style={pill} />}
      <AnimatedView style={hop}>
        <Icon size={sidebar ? 22 : 24} color={color} active={focused} />
        {count !== null ? (
          <View className="absolute -right-s3 -top-s1 min-w-s4 items-center rounded-pill bg-brand-primary px-s1">
            <Text variant="caption" tone="inverse" className="font-semibold">
              {count}
            </Text>
          </View>
        ) : null}
      </AnimatedView>
    </View>
  );
}

/** Expo Router hides a tab whose `href` is null by giving it `display: none`; this bar skips such tabs. */
const isHidden = (style: unknown) => StyleSheet.flatten(style as StyleProp<ViewStyle>)?.display === 'none';

export function TabBar({ state, descriptors, navigation, sidebar }: BottomTabBarProps & { sidebar: boolean }) {
  const insets = useSafeAreaInsets();
  const language = useLanguage();

  const items = state.routes.map((route, index) => {
    const { options } = descriptors[route.key]!;
    if (isHidden(options.tabBarItemStyle)) return null;
    const label = options.title ?? route.name;
    const focused = state.index === index;
    const Icon = ICONS[route.name] ?? MoreIcon;
    const color = focused ? colors.brand.primary : colors.text.muted;
    const badge = typeof options.tabBarBadge === 'number' && options.tabBarBadge > 0 ? options.tabBarBadge : 0;
    const count = language === 'bn' ? toBanglaDigits(String(badge)) : String(badge);

    const onPress = () => {
      const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
      if (!focused && !event.defaultPrevented) navigation.navigate(route.name, route.params);
    };

    return (
      <Pressable
        key={route.key}
        accessibilityRole="tab"
        aria-selected={focused}
        accessibilityLabel={badge > 0 ? [label, count].join(', ') : label}
        onPress={onPress}
        className={cn(
          'min-h-touch items-center rounded-md active:bg-surface web:hover:bg-surface',
          sidebar ? 'flex-row gap-s3 px-s4 py-s3' : 'flex-1 justify-center gap-s1 py-s2',
          sidebar && focused && 'bg-brand-primarySoft',
        )}
      >
        <TabIcon Icon={Icon} focused={focused} color={color} sidebar={sidebar} count={badge > 0 ? count : null} />
        <Text variant={sidebar ? 'bodyStrong' : 'small'} style={{ color }} numberOfLines={1}>
          {label}
        </Text>
      </Pressable>
    );
  });

  if (sidebar) {
    return (
      <View
        accessibilityRole="tablist"
        className="w-56 gap-s1 border-r border-line bg-app px-s3"
        style={{ paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }}
      >
        {items}
      </View>
    );
  }

  return (
    <View
      accessibilityRole="tablist"
      className="flex-row border-t border-line bg-app px-s2"
      style={{ paddingBottom: Math.max(insets.bottom, 4) }}
    >
      {items}
    </View>
  );
}
