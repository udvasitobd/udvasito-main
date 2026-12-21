/**
 * The map in rows: a titled card, one fact per row with a smaller line under it, led by the same little picture the
 * map uses. Everything on the map is here too; a row with a mark is a button that moves the map to it.
 */
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { ListGroup, Text } from '@/components';
import { cn } from '@/lib/cn';

import type { Mark } from './marks';
import { MarkIcon } from './Pins';

export type Fact = {
  key: string;
  title: string;
  detail: string | null;
  kind: Mark['kind'];
  /** The mark this row shows on the map. */
  mark: string;
};

type Props = {
  title: string;
  facts: readonly Fact[];
  selected: string | null;
  onSelect: (mark: string) => void;
};

export function FactList({ title, facts, selected, onSelect }: Props) {
  const { t } = useTranslation();
  return (
    <ListGroup title={title}>
      {facts.map((fact) => (
        <Pressable
          key={fact.key}
          accessibilityRole="button"
          accessibilityHint={t('map.rowHint')}
          aria-current={fact.mark === selected ? 'true' : undefined}
          onPress={() => onSelect(fact.mark)}
          className={cn(
            'min-h-touch flex-row items-center gap-s3 px-s4 py-s3 active:bg-surface web:transition-colors web:hover:bg-surface',
            fact.mark === selected && 'bg-info-bg web:hover:bg-info-bg',
          )}
        >
          <MarkIcon kind={fact.kind} />
          <View className="min-w-0 flex-1 gap-s1">
            <Text variant="bodyStrong">{fact.title}</Text>
            {fact.detail ? <Text tone="muted">{fact.detail}</Text> : null}
          </View>
        </Pressable>
      ))}
    </ListGroup>
  );
}
