/** The map in rows: a titled card, one fact per row with a smaller line under it. Everything on the map is here too. */
import { View } from 'react-native';

import { ListGroup, Text } from '@/components';

export type Fact = { key: string; title: string; detail: string | null };

export function FactList({ title, facts }: { title: string; facts: readonly Fact[] }) {
  return (
    <ListGroup title={title}>
      {facts.map((fact) => (
        <View key={fact.key} className="min-h-touch justify-center gap-s1 px-s4 py-s3">
          <Text variant="bodyStrong">{fact.title}</Text>
          {fact.detail ? <Text tone="muted">{fact.detail}</Text> : null}
        </View>
      ))}
    </ListGroup>
  );
}
