import { type Recurrence, parseToMinor, simulate } from '@lifepocket/financial-engine';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { DateField } from '@/date-field';
import { dateError, shortDate } from '@/format';
import { useLedger } from '@/state/ledger';
import { colors, radius, space, themedStyles } from '@/theme';
import { Amount, BackHeader, Button, Card, Chips, Field, Muted, Note, Screen } from '@/ui';

const REPEATS: { value: Recurrence; label: string }[] = [
  { value: 'none', label: 'One time' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
];

export default function SimulatorScreen() {
  const { allowanceInput, allowance, settings, today, horizon, money } = useLedger();
  const router = useRouter();
  const [amount, setAmount] = useState('');
  const [on, setOn] = useState<string>(today);
  const [recurrence, setRecurrence] = useState<Recurrence>('none');

  if (allowance.status !== 'ok' || !horizon) {
    return (
      <Screen>
        <BackHeader title="Can I afford it?" />
        <Card style={{ padding: space.lg, gap: space.md }}>
          <Muted>Finish your payday and essentials setup first, so there is a baseline to compare with.</Muted>
          <Button label="Open settings" onPress={() => router.replace('/settings')} />
        </Card>
      </Screen>
    );
  }

  const amountMinor = parseToMinor(amount, settings.currency);
  const onError = dateError(on.trim()) ?? (on.trim() < today ? 'Pick today or a later date' : null);
  const ready = amountMinor !== null && amountMinor > 0 && !onError;
  const result = ready ? simulate(allowanceInput, { amountMinor, on: on.trim(), recurrence }) : null;
  const after = result?.hypothetical.status === 'ok' ? result.hypothetical : null;

  let verdict: string | null = null;
  if (result && after) {
    if (result.occurrences === 0) {
      verdict = `That date is after ${shortDate(horizon)}, so it does not touch this pay period.`;
    } else if (after.shortfallMinor > 0) {
      verdict = `You would be ${money(after.shortfallMinor)} short before payday.`;
    } else if (after.perDayMinor === allowance.perDayMinor) {
      verdict = 'No change to your daily amount.';
    } else {
      verdict = `No shortfall. Your daily amount drops by ${money(allowance.perDayMinor - after.perDayMinor)}.`;
    }
  }

  return (
    <Screen>
      <BackHeader title="Can I afford it?" />

      <Field
        label={`Cost (${settings.currency})`}
        value={amount}
        onChangeText={setAmount}
        placeholder="0"
        keyboardType="decimal-pad"
        autoFocus
      />
      <DateField
        label="When"
        value={on}
        onChange={setOn}
        today={today}
        min={today}
        error={on.trim() === '' ? null : onError}
      />
      <Chips label="Repeats" options={REPEATS} value={recurrence} onChange={setRecurrence} />

      {result && after && verdict ? (
        <>
          <View style={[local.verdict, after.shortfallMinor > 0 && local.verdictWarn]}>
            <Text style={[local.verdictText, after.shortfallMinor > 0 && { color: colors.warnInk }]}>
              {verdict}
            </Text>
          </View>
          <Card>
            <View style={[local.row, local.head]}>
              <Text style={[local.cell, { flex: 1.5 }]} />
              <Text style={local.cell}>Now</Text>
              <Text style={local.cell}>If you buy</Text>
            </View>
            <View style={local.row}>
              <Text style={[local.name, { flex: 1.5 }]}>Safe to spend a day</Text>
              <Amount style={local.num}>{money(allowance.perDayMinor)}</Amount>
              <Amount style={local.num}>{money(after.perDayMinor)}</Amount>
            </View>
            <View style={local.row}>
              <Text style={[local.name, { flex: 1.5 }]}>Left to spend freely</Text>
              <Amount style={local.num}>{money(Math.max(0, allowance.breakdown.poolMinor))}</Amount>
              <Amount style={local.num}>{money(Math.max(0, after.breakdown.poolMinor))}</Amount>
            </View>
            <View style={[local.row, { borderBottomWidth: 0 }]}>
              <Text style={[local.name, { flex: 1.5 }]}>Cost before payday</Text>
              <Amount style={local.num}>{money(0)}</Amount>
              <Amount style={local.num}>{money(result.scenarioCostMinor)}</Amount>
            </View>
          </Card>
        </>
      ) : (
        <Card style={{ padding: space.lg }}>
          <Muted>Enter a cost to compare your daily amount with and without the purchase.</Muted>
        </Card>
      )}

      <Note>
        This is a what-if. Nothing here is saved to your records, and your next pay is not counted.
      </Note>
    </Screen>
  );
}

const local = themedStyles(() => ({
  verdict: { backgroundColor: colors.primaryTint, borderRadius: radius.lg, padding: space.lg },
  verdictWarn: { backgroundColor: colors.surface, borderWidth: 1.5, borderColor: colors.warn },
  verdictText: { fontSize: 16, fontWeight: '700', color: colors.onTint, lineHeight: 22 },
  row: {
    minHeight: 52,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  head: { minHeight: 40 },
  cell: { flex: 1, textAlign: 'right', fontSize: 12, fontWeight: '700', color: colors.muted },
  name: { fontSize: 14, fontWeight: '600', color: colors.ink },
  num: { flex: 1, textAlign: 'right' },
}));
