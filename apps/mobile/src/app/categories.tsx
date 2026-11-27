import { useRouter } from 'expo-router';
import { useState } from 'react';

import { useLedger } from '@/state/ledger';
import { space } from '@/theme';
import { BackHeader, Button, Card, Chips, Muted, Row, Screen } from '@/ui';

type Direction = 'expense' | 'income';

export default function CategoriesScreen() {
  const { categories } = useLedger();
  const router = useRouter();
  const [direction, setDirection] = useState<Direction>('expense');
  const shown = categories.filter((c) => c.direction === direction);

  return (
    <Screen
      footer={
        <Button
          label={direction === 'expense' ? 'Add expense category' : 'Add income category'}
          onPress={() => router.push({ pathname: '/category', params: { direction } })}
        />
      }>
      <BackHeader title="Categories" />
      <Chips
        options={[
          { value: 'expense', label: 'Expenses' },
          { value: 'income', label: 'Income' },
        ]}
        value={direction}
        onChange={setDirection}
      />
      {shown.length === 0 ? (
        <Card style={{ padding: space.lg }}>
          <Muted>No categories here yet.</Muted>
        </Card>
      ) : (
        <Card>
          {shown.map((c, i) => (
            <Row
              key={c.id}
              title={c.name}
              subtitle={c.direction === 'expense' ? (c.essential ? 'Essential' : 'Optional spending') : undefined}
              onPress={() => router.push({ pathname: '/category', params: { id: c.id } })}
              last={i === shown.length - 1}
            />
          ))}
        </Card>
      )}
    </Screen>
  );
}
