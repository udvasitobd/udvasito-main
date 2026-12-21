/**
 * Screen frame — skip link (web) + specs §1.4.2 header (back button when not a root · title · CMP-LanguageToggle · CMP-PracticeBadge)
 * + CMP-OfflineBanner + CMP-UpdateBanner + scrollable content (16 px padding on phones, 24 px from 768 px, max width
 * 720).
 */
import { router, type Href } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Easing, Platform, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { cn } from '@/lib/cn';
import { useReduceMotion, USE_NATIVE_DRIVER } from '@/lib/motion';
import { breakpoints, colors } from '@/theme/tokens';

import { AnimatedView } from './AnimatedView';
import { ChevronLeft } from './icons';
import { LanguageToggle } from './LanguageToggle';
import { OfflineBanner } from './OfflineBanner';
import { PracticeBadge } from './PracticeBadge';
import { SkipLink, useMainArea } from './SkipLink';
import { Text } from './Text';
import { UpdateBanner } from './UpdateBanner';

/** The UDVASITO symbol (assets/logo/udvasito-symbol-red.svg) — a mark only, never behind text (§1.3.1). */
export function LogoMark({ size = 32, color = colors.brand.logoRed }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={(size * 97.885) / 89.109} viewBox="0 0 89.109 97.885" aria-hidden>
      <Path
        fillRule="evenodd"
        fill={color}
        d="M 42.453 1.146 A 2.500 2.500 0 0 1 46.655 1.146 L 66.409 31.802 A 26.000 26.000 0 1 1 22.699 31.802 Z M 27.574 39.705 A 18.070 18.070 0 0 1 37.785 29.131 A 1.950 1.950 0 0 1 39.246 32.747 A 14.170 14.170 0 0 0 31.239 41.039 A 1.950 1.950 0 0 1 27.574 39.705 Z"
      />
      <Path
        fill={color}
        d="M 82.596 58.246 A 40.000 40.000 0 0 1 6.512 58.246 A 3.000 3.000 0 0 1 12.218 56.392 A 34.000 34.000 0 0 0 76.890 56.392 A 3.000 3.000 0 0 1 82.596 58.246 Z"
      />
      <Path
        fill={color}
        d="M 88.653 73.441 A 52.000 52.000 0 0 1 0.455 73.441 A 3.000 3.000 0 0 1 5.544 70.261 A 46.000 46.000 0 0 0 83.564 70.261 A 3.000 3.000 0 0 1 88.653 73.441 Z"
      />
    </Svg>
  );
}

type Props = {
  title?: string;
  /** Root screens show the logo instead of a back button. */
  root?: boolean;
  practice?: boolean;
  children: ReactNode;
  footer?: ReactNode;
  scroll?: boolean;
  /** Admin screens (specs §3.6): up to 1120 px wide instead of 720 px, for the two-column layout from 1024 px. */
  wide?: boolean;
  contentClassName?: string;
  /** Where the back button goes when there is no page to go back to (a link opened directly); Home by default. */
  backHref?: Href;
  /** Stays in place, edge to edge, while the rows scroll under it (the map); beside the rows from 1024 px. */
  pinned?: ReactNode;
};

const NARROW_HEADER = 420;

/** How far a page's content rises into place when it opens on the web (Android pages already slide in). */
const RISE_FROM = 10;
const RISE_MS = 240;

/** The page content rises a few pixels into place as it opens — web only, and not with "reduce motion". */
function useRise() {
  const still = useReduceMotion();
  const on = Platform.OS === 'web' && !still;
  const [y] = useState(() => new Animated.Value(on ? RISE_FROM : 0));
  useEffect(() => {
    if (!on) {
      y.setValue(0);
      return;
    }
    const move = Animated.timing(y, {
      toValue: 0,
      duration: RISE_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: USE_NATIVE_DRIVER,
    });
    move.start();
    return () => move.stop();
  }, [y, on]);
  return on ? { transform: [{ translateY: y }] } : undefined;
}

/** The pinned part takes this much of the window's height, within limits; a lower window scrolls it with the rows. */
const PINNED_PART = 0.44;
const PINNED_MIN = 240;
const PINNED_MAX = 480;
const LOW_WINDOW = 560;

/** The pinned part above its rows, whose rounded edge slides over it — or beside them in a wide window. */
function WithPinned({
  pinned,
  wide,
  windowHeight,
  children,
}: {
  pinned: ReactNode;
  wide: boolean;
  windowHeight: number;
  children: ReactNode;
}) {
  const height = Math.round(Math.min(PINNED_MAX, Math.max(PINNED_MIN, windowHeight * PINNED_PART)));
  if (!wide && windowHeight < LOW_WINDOW) {
    return (
      <ScrollView className="flex-1 bg-app" keyboardShouldPersistTaps="handled">
        <View style={{ height: PINNED_MIN }}>{pinned}</View>
        {children}
      </ScrollView>
    );
  }
  return (
    <View className={cn('flex-1', wide && 'flex-row-reverse')}>
      <View className={wide ? 'flex-1' : undefined} style={wide ? undefined : { height }}>
        {pinned}
      </View>
      <ScrollView
        className={cn('bg-app', wide ? 'max-w-rows border-r border-line' : '-mt-s4 flex-1 rounded-t-sheet shadow-lg')}
        contentContainerClassName="grow"
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
    </View>
  );
}

export function Screen({
  title,
  root = false,
  practice = false,
  children,
  footer,
  scroll = true,
  wide = false,
  contentClassName,
  backHref = '/home',
  pinned,
}: Props) {
  const { t } = useTranslation();
  const { width, height } = useWindowDimensions();
  const main = useMainArea();
  const pad = width >= breakpoints.md ? 'px-s6' : 'px-s4';
  // Below this width the practice pill would squeeze the title to nothing, so it gets its own row under the header.
  const narrow = width < NARROW_HEADER;

  const back = () => (router.canGoBack() ? router.back() : router.replace(backHref));
  const rise = useRise();

  const body = (
    <AnimatedView
      className={cn('w-full self-center gap-s4 py-s4', wide ? 'max-w-wide' : 'max-w-content', pad, contentClassName)}
      style={rise}
    >
      {children}
    </AnimatedView>
  );

  return (
    <SafeAreaView edges={['top', 'left', 'right']} className="flex-1 bg-app">
      <SkipLink main={main} />
      <OfflineBanner />
      <UpdateBanner />
      <View role="banner" className="border-b border-line bg-app">
        <View className={cn('flex-row items-center gap-s2 py-s2', pad)}>
          {root ? (
            <View className="min-h-touch flex-row items-center gap-s2">
              <LogoMark />
              <Text variant="heading" tone="brand" accessibilityRole="header">
                {title ?? t('common.appName')}
              </Text>
            </View>
          ) : (
            <>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('common.back')}
                onPress={back}
                className="min-h-touch min-w-touch items-center justify-center rounded-pill active:bg-surface web:hover:bg-surface"
              >
                <ChevronLeft size={26} color={colors.text.primary} aria-hidden />
              </Pressable>
              {title ? (
                <Text variant="heading" accessibilityRole="header" numberOfLines={2} className="min-w-0 flex-1">
                  {title}
                </Text>
              ) : null}
            </>
          )}
          {root || !title ? <View className="flex-1" /> : null}
          {practice && !narrow ? <PracticeBadge /> : null}
          <LanguageToggle />
        </View>
        {practice && narrow ? (
          <View className={cn('items-center border-t border-line py-s1', pad)}>
            <PracticeBadge />
          </View>
        ) : null}
      </View>
      <View {...main} className="flex-1 web:outline-none">
        {pinned ? (
          <WithPinned pinned={pinned} wide={width >= breakpoints.lg} windowHeight={height}>
            {body}
          </WithPinned>
        ) : scroll ? (
          <ScrollView className="flex-1 bg-app" contentContainerClassName="grow" keyboardShouldPersistTaps="handled">
            {body}
          </ScrollView>
        ) : (
          body
        )}
      </View>
      {footer ? (
        <SafeAreaView edges={['bottom']} className={cn('border-t border-line bg-app py-s3', pad)}>
          {footer}
        </SafeAreaView>
      ) : null}
    </SafeAreaView>
  );
}
