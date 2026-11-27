import { parseToMinor } from '@lifepocket/financial-engine';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, Text, View } from 'react-native';

import * as repo from '@/db/repo';
import { shortDate } from '@/format';
import { useLedger } from '@/state/ledger';
import { colors, space } from '@/theme';
import {
  Amount,
  BackHeader,
  Button,
  Card,
  Field,
  Muted,
  Note,
  ProgressBar,
  Screen,
  styles as ui,
  useGoBack,
} from '@/ui';

export default function GoalScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { goals, settings, unreservedMinor, reserveShortfallMinor, mutate, money } = useLedger();
  const goBack = useGoBack();
  const goal = goals.find((g) => g.id === id);

  const [amount, setAmount] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!goal) {
    return (
      <Screen>
        <BackHeader title="Savings goal" />
        <Card style={{ padding: space.lg }}>
          <Muted>This goal no longer exists.</Muted>
        </Card>
      </Screen>
    );
  }

  const amountMinor = parseToMinor(amount, settings.currency);
  const left = Math.max(0, goal.targetMinor - goal.reservedMinor);

  async function adjust(direction: 1 | -1) {
    if (busy) return;
    if (amountMinor === null || amountMinor <= 0) {
      setMessage('Enter an amount greater than zero');
      return;
    }
    if (direction === 1 && amountMinor > unreservedMinor) {
      setMessage(
        unreservedMinor === 0
          ? 'All your cash is already reserved or spent.'
          : `Only ${money(unreservedMinor)} of your cash is still free to reserve.`,
      );
      return;
    }
    if (direction === -1 && amountMinor > goal!.reservedMinor) {
      setMessage(`Only ${money(goal!.reservedMinor)} is reserved for this goal.`);
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      await mutate((db) => repo.adjustGoalReserve(db, goal!.id, direction * amountMinor));
      setAmount('');
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Could not save. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  function confirmDelete() {
    const text =
      goal!.reservedMinor > 0
        ? `${money(goal!.reservedMinor)} will be released back into your daily amount.`
        : 'This removes the goal.';
    const run = () =>
      void mutate((db) => repo.deleteGoal(db, goal!.id)).then(goBack, () =>
        setMessage('Could not delete. Please try again.'),
      );
    if (Platform.OS === 'web') {
      if (globalThis.confirm?.(`Delete this goal? ${text}`)) run();
      return;
    }
    Alert.alert('Delete this goal?', text, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: run },
    ]);
  }

  return (
    <Screen footer={<Button label="Delete goal" variant="danger" small onPress={confirmDelete} />}>
      <BackHeader title={goal.name} />

      <Card style={{ padding: space.lg, gap: space.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
          <Amount style={{ fontSize: 28 }}>{money(goal.reservedMinor)}</Amount>
          <Muted>of {money(goal.targetMinor)}</Muted>
        </View>
        <ProgressBar ratio={goal.reservedMinor / goal.targetMinor} />
        <Muted>
          {left === 0 ? 'Target reached.' : `${money(left)} to go`}
          {goal.targetDate ? ` · by ${shortDate(goal.targetDate)}` : ''}
        </Muted>
      </Card>

      {reserveShortfallMinor > 0 ? (
        <Card style={{ padding: space.lg, borderColor: colors.warn, borderWidth: 1.5 }}>
          <Text style={[ui.muted, ui.warnText]}>
            Your reserves are {money(reserveShortfallMinor)} more than the cash you have. Release some,
            or top up your accounts.
          </Text>
        </Card>
      ) : null}

      <Field
        label={`Amount (${settings.currency})`}
        value={amount}
        onChangeText={(t) => {
          setAmount(t);
          setMessage(null);
        }}
        placeholder="0"
        keyboardType="decimal-pad"
        hint={`${money(unreservedMinor)} of your cash is free to reserve.`}
        error={message}
      />
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <View style={{ flex: 1 }}>
          <Button label="Reserve" onPress={() => void adjust(1)} disabled={busy} />
        </View>
        <View style={{ flex: 1 }}>
          <Button label="Release" variant="secondary" onPress={() => void adjust(-1)} disabled={busy} />
        </View>
      </View>

      <Note>
        Reserving does not move money. It stays in your accounts and is held back from Safe to Spend
        until you release it.
      </Note>
    </Screen>
  );
}
