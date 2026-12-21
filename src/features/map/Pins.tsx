/**
 * Our own map marks (CMP-Map) and the same little pictures beside the rows: a pin with a cross (the hospital), a
 * circle over a thana, a green bubble with the number of ready donors, a drop with a tick (said yes), a scooter (on
 * the way) and a blue dot (you). Each has its own shape, never only its own colour. They pop in, grow when picked, and
 * what is live beats softly — all still with "reduce motion".
 */
import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Easing, Pressable, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { Text } from '@/components';
import { AnimatedView } from '@/components/AnimatedView';
import { cn } from '@/lib/cn';
import { USE_NATIVE_DRIVER } from '@/lib/motion';
import { colors } from '@/theme/tokens';

import type { Mark } from './marks';

type Kind = Mark['kind'];

const red = colors.brand.primary;
const navy = colors.brand.navy;
const white = colors.bg.app;
const green = colors.status.success;
const blue = colors.status.info;

const Cross = ({ x, y, size, color }: { x: number; y: number; size: number; color: string }) => {
  const arm = size / 3;
  return (
    <>
      <Rect x={x - arm / 2} y={y - size / 2} width={arm} height={size} rx={arm / 4} fill={color} />
      <Rect x={x - size / 2} y={y - arm / 2} width={size} height={arm} rx={arm / 4} fill={color} />
    </>
  );
};

const DROP = 'M20 3.5c4.6 6.6 14 17.4 14 26.5a14 14 0 0 1-28 0C6 20.9 15.4 10.1 20 3.500Z';

/** The scooter: two wheels, the deck, the handlebar and a seat; drawn on 24 × 24. */
const Scooter = ({ color }: { color: string }) => (
  <>
    <Circle cx={6.2} cy={17.2} r={2.5} stroke={color} strokeWidth={1.9} fill="none" />
    <Circle cx={18.2} cy={17.2} r={2.5} stroke={color} strokeWidth={1.9} fill="none" />
    <Path
      d="M8.7 17.200h4.100c.6-3 1.9-4.6 4.1-5.400L15.3 5.600h-2.500M6.2 12.500h5.300M16.9 11.800l1.3 2.900M3.7 14.700c.5-1.4 1.4-2.2 2.5-2.2"
      stroke={color}
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
    />
  </>
);

/** The small picture of a mark: beside its row, and inside the bigger ones on the map. */
export function MarkIcon({ kind, size = 32 }: { kind: Kind; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 40 40" aria-hidden>
      {kind === 'hospital' ? (
        <>
          <Circle cx={20} cy={20} r={18} fill={red} />
          <Cross x={20} y={20} size={18} color={white} />
        </>
      ) : null}
      {kind === 'area' ? (
        <>
          <Circle
            cx={20}
            cy={20}
            r={16}
            fill={colors.brand.primarySoft}
            stroke={red}
            strokeWidth={2.5}
            strokeDasharray="5 4"
          />
          <Circle cx={20} cy={20} r={4.5} fill={red} />
        </>
      ) : null}
      {kind === 'count' ? (
        <>
          <Circle cx={20} cy={20} r={18} fill={green} />
          <Path d="M20 8c3.3 4.7 8.5 10.3 8.5 15.500a8.5 8.5 0 0 1-17 0C11.5 18.3 16.7 12.7 20 8Z" fill={white} />
        </>
      ) : null}
      {kind === 'donor' ? (
        <>
          <Path d={DROP} fill={red} transform="translate(0 -3)" />
          <Path
            d="m14 26.5 4.3 4.200L26.5 22"
            stroke={white}
            strokeWidth={3.4}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
            transform="translate(0 -1)"
          />
        </>
      ) : null}
      {kind === 'trip' ? (
        <>
          <Circle cx={20} cy={20} r={18} fill={navy} />
          <Svg x={7} y={6.5} width={26} height={26} viewBox="0 0 24 24">
            <Scooter color={white} />
          </Svg>
        </>
      ) : null}
      {kind === 'me' ? (
        <>
          <Circle cx={20} cy={20} r={18} fill={colors.status.infoBg} />
          <Circle cx={20} cy={20} r={10} fill={blue} stroke={white} strokeWidth={3} />
        </>
      ) : null}
    </Svg>
  );
}

const HospitalPin = () => (
  <Svg width={46} height={57} viewBox="0 0 46 57">
    <Path
      d="M23 2.500A20.5 20.5 0 0 1 43.5 23c0 13.4-11.7 22.4-18.1 29.900a3.2 3.2 0 0 1-4.8 0C14.2 45.4 2.5 36.4 2.5 23A20.5 20.5 0 0 1 23 2.500Z"
      fill={red}
      stroke={white}
      strokeWidth={3}
    />
    <Circle cx={23} cy={23} r={13} fill={white} />
    <Cross x={23} y={23} size={17} color={red} />
  </Svg>
);

const DonorDrop = () => (
  <Svg width={44} height={52} viewBox="2 0 36 46">
    <Path d={DROP} fill={red} stroke={white} strokeWidth={3} strokeLinejoin="round" />
    <Path
      d="M11.5 29.500c0 4.2 2.7 7.3 6.3 8.3"
      stroke={white}
      strokeOpacity={0.45}
      strokeWidth={2.2}
      strokeLinecap="round"
      fill="none"
    />
    <Path
      d="m14.5 28.5 4 4 7-8"
      stroke={white}
      strokeWidth={3.4}
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
    />
  </Svg>
);

/** Bigger for more donors, so the eye finds where most are; the number itself is always written. */
const bubbleSize = (text: string) => {
  const count = Number(text.replace(/[০-৯]/g, (digit) => String('০১২৩৪৫৬৭৮৯'.indexOf(digit))));
  return Number.isFinite(count) ? Math.min(68, 44 + Math.round(Math.sqrt(count) * 5)) : 44;
};

/** A ring that grows and fades, again and again: this is live, or this is where to look. */
function Beat({ size, color, still }: { size: number; color: string; still: boolean }) {
  const [beat] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (still) return;
    const loop = Animated.loop(
      Animated.timing(beat, {
        toValue: 1,
        duration: 2_200,
        easing: Easing.out(Easing.quad),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
    );
    loop.start();
    return () => {
      loop.stop();
      beat.setValue(0);
    };
  }, [beat, still]);
  if (still) return null;
  return (
    <AnimatedView
      pointerEvents="none"
      className="absolute rounded-pill"
      style={{
        width: size,
        height: size,
        backgroundColor: color,
        opacity: beat.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0] }),
        transform: [{ scale: beat.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1.9] }) }],
      }}
    />
  );
}

/** Where on the mark its place is: a pin and a drop point at it, everything else sits on it. */
export const anchorOf = (kind: Kind): 'bottom' | 'center' =>
  kind === 'hospital' || kind === 'donor' ? 'bottom' : 'center';

/** Drawn on top of each other in this order; the picked one is always on top. */
const ORDER: readonly Kind[] = ['area', 'count', 'me', 'donor', 'hospital', 'trip'];
export const layerOf = (kind: Kind, picked: boolean): number => (picked ? ORDER.length : ORDER.indexOf(kind));

const Name = ({ text, dark }: { text: string; dark: boolean }) => (
  <View className={cn('rounded-sm px-s2 shadow-sm', dark ? 'bg-brand-navy' : 'border border-line bg-app')}>
    <Text
      variant="small"
      tone={dark ? 'inverse' : 'default'}
      numberOfLines={1}
      maxFontSizeMultiplier={1.3}
      className="font-semibold"
    >
      {text}
    </Text>
  </View>
);

function Picture({ mark, still }: { mark: Mark; still: boolean }) {
  switch (mark.kind) {
    case 'hospital':
      return <HospitalPin />;
    case 'donor':
      return <DonorDrop />;
    case 'area':
      return (
        <View
          className="items-center justify-center rounded-pill border-2 border-dashed border-brand-primary"
          style={{ width: 132, height: 132, backgroundColor: `${red}22` }}
        >
          <View className="h-3 w-3 rounded-pill bg-brand-primary" />
        </View>
      );
    case 'count': {
      const size = bubbleSize(mark.text);
      return (
        <View
          className="items-center justify-center rounded-pill border-2 border-app bg-success shadow-md"
          style={{ width: size, height: size }}
        >
          <Svg width={12} height={14} viewBox="5 2 30 43" aria-hidden>
            <Path d={DROP} fill={white} />
          </Svg>
          <Text variant="bodyStrong" tone="inverse" maxFontSizeMultiplier={1.3} style={{ lineHeight: 20 }}>
            {mark.text}
          </Text>
        </View>
      );
    }
    case 'trip':
      return (
        <View className="h-12 w-12 items-center justify-center">
          <Beat size={48} color={navy} still={still} />
          <View className="h-12 w-12 items-center justify-center rounded-pill border-2 border-app bg-brand-navy shadow-md">
            <Svg width={28} height={28} viewBox="0 0 24 24">
              <Scooter color={white} />
            </Svg>
          </View>
        </View>
      );
    case 'me':
      return (
        <View className="h-12 w-12 items-center justify-center">
          <Beat size={30} color={blue} still={still} />
          <View className="h-6 w-6 rounded-pill border-2 border-app bg-info shadow-md" style={{ borderWidth: 3 }} />
        </View>
      );
  }
}

type Props = {
  mark: Mark;
  picked: boolean;
  /** Its place in the list: the marks pop in one after another. */
  index: number;
  still: boolean;
  onPress: () => void;
};

/** One mark on the map. Hidden from screen readers and the keyboard: its row says the same and does the same. */
export function Pin({ mark, picked, index, still, onPress }: Props) {
  const [shown] = useState(() => new Animated.Value(still ? 1 : 0));
  const [grown] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (still) {
      shown.setValue(1);
      return;
    }
    const pop = Animated.spring(shown, {
      toValue: 1,
      delay: Math.min(index, 8) * 60,
      friction: 6,
      tension: 90,
      useNativeDriver: USE_NATIVE_DRIVER,
    });
    pop.start();
    return () => pop.stop();
    // The order only matters for the first pop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown, still]);
  useEffect(() => {
    const toValue = picked ? 1.15 : 1;
    if (still) {
      grown.setValue(toValue);
      return;
    }
    const grow = Animated.spring(grown, { toValue, friction: 5, tension: 120, useNativeDriver: USE_NATIVE_DRIVER });
    grow.start();
    return () => grow.stop();
  }, [grown, picked, still]);

  const atFoot = anchorOf(mark.kind) === 'bottom';
  const named =
    mark.kind === 'donor' || mark.kind === 'trip' || ((mark.kind === 'hospital' || mark.kind === 'area') && picked);
  let name: ReactNode = null;
  if (named) {
    // Beside the picture without moving it: the place it points at stays exact.
    name = (
      <View
        pointerEvents="none"
        className="absolute left-0 right-0 items-center"
        style={atFoot ? { bottom: '100%' } : { top: '100%' }}
      >
        <View style={{ width: 168 }} className="items-center">
          <Name text={mark.text} dark={mark.kind === 'trip' || picked} />
        </View>
      </View>
    );
  }
  return (
    <AnimatedView
      style={{ transform: [{ scale: Animated.multiply(shown, grown) }], transformOrigin: atFoot ? 'bottom' : 'center' }}
    >
      <Pressable
        aria-hidden
        focusable={false}
        tabIndex={-1}
        importantForAccessibility="no-hide-descendants"
        onPress={onPress}
        className="items-center"
      >
        <Picture mark={mark} still={still} />
        {name}
      </Pressable>
    </AnimatedView>
  );
}
