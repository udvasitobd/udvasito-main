/**
 * The map at the top of SCR-M11 and SCR-D08 (CMP-Map): the canvas, its buttons (closer, further, everything) and the
 * map data credit. The canvas' code loads here, after the rows are already on the page. When there is no picture —
 * offline, no WebGL, the map service down — it says so and offers another try; the rows have everything.
 */
import { useEffect, useRef, useState, type ComponentType } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Banner, Button, Skeleton, Text, useLanguage } from '@/components';
import { Minus, Plus, type LucideIcon } from '@/components/icons';
import { Scan } from '@/components/lazyIcons';
import { useReduceMotion } from '@/lib/motion';
import { colors } from '@/theme/tokens';

import type { MapCanvasProps, MapHandle } from './canvas';
import type { Mark } from './marks';

function MapButton({ label, icon: Icon, onPress }: { label: string; icon: LucideIcon; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      className="h-12 w-12 items-center justify-center rounded-pill border border-line bg-app shadow-md active:bg-surface web:hover:bg-surface web:transition-transform web:active:scale-95"
    >
      <Icon size={22} color={colors.brand.navy} aria-hidden />
    </Pressable>
  );
}

type Props = {
  marks: readonly Mark[];
  selected: string | null;
  picks: number;
  onSelect: (key: string | null) => void;
  /** Changes when the map should show everything again (the reader's own position came onto it). */
  fit?: string;
};

export function MapPanel({ marks, selected, picks, onSelect, fit = '' }: Props) {
  const { t } = useTranslation();
  const language = useLanguage();
  const still = useReduceMotion();
  const canvas = useRef<MapHandle>(null);
  const [Canvas, setCanvas] = useState<ComponentType<MapCanvasProps> | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  // Each try starts a fresh canvas.
  const [tries, setTries] = useState(0);

  useEffect(() => {
    let current = true;
    import('./MapCanvas').then(
      (loaded) => {
        if (current) setCanvas(() => loaded.MapCanvas);
      },
      () => {
        if (current) setState('failed');
      },
    );
    return () => {
      current = false;
    };
  }, [tries]);

  const shown = useRef(fit);
  useEffect(() => {
    if (shown.current === fit) return;
    shown.current = fit;
    canvas.current?.showAll();
  }, [fit]);

  const retry = () => {
    setState('loading');
    setTries((times) => times + 1);
  };

  if (state === 'failed') {
    return (
      <View className="flex-1 justify-center bg-surface p-s4">
        <Banner
          kind="info"
          text={t('map.failed')}
          action={<Button label={t('common.retry')} variant="secondary" size="sm" onPress={retry} />}
        />
      </View>
    );
  }
  return (
    <View className="flex-1 overflow-hidden" style={{ backgroundColor: colors.map.land }}>
      {Canvas ? (
        <Canvas
          key={tries}
          ref={canvas}
          marks={marks}
          language={language}
          selected={selected}
          picks={picks}
          onSelect={onSelect}
          onReady={() => setState('ready')}
          onFail={() => setState('failed')}
          still={still}
          label={t('map.label')}
        />
      ) : null}
      {state === 'loading' ? <Skeleton className="absolute inset-0 rounded-none" /> : null}
      {state === 'ready' ? (
        <>
          <View className="absolute right-s3 top-s3 gap-s2" pointerEvents="box-none">
            <MapButton label={t('map.zoomIn')} icon={Plus} onPress={() => canvas.current?.zoomIn()} />
            <MapButton label={t('map.zoomOut')} icon={Minus} onPress={() => canvas.current?.zoomOut()} />
            <MapButton label={t('map.showAll')} icon={Scan} onPress={() => canvas.current?.showAll()} />
          </View>
          <View pointerEvents="none" className="absolute bottom-s4 left-s2 rounded-sm bg-app/80 px-s2">
            <Text variant="caption" tone="muted" maxFontSizeMultiplier={1.3}>
              {t('map.creditShort')}
            </Text>
          </View>
        </>
      ) : null}
    </View>
  );
}
