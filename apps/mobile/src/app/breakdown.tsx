import { useRouter } from 'expo-router';
import { Text, View } from 'react-native';

import { shortDate } from '@/format';
import { useLedger } from '@/state/ledger';
import { colors, radius, space, themedStyles } from '@/theme';
import { Amount, BackHeader, Button, Card, Muted, Note, Row, Screen } from '@/ui';

export default function BreakdownScreen() {
  const { allowance, accounts, obligations, goals, debts, today, horizon, money } = useLedger();
  const router = useRouter();

  if (allowance.status !== 'ok' || !horizon) {
    return (
      <Screen>
        <BackHeader title="Safe to spend" />
        <Card style={{ padding: space.lg, gap: space.md }}>
          <Muted>
            LifePocket needs your next payday and how much you still need for essentials before it can
            work this out.
          </Muted>
          <Button label="Open settings" onPress={() => router.replace('/settings')} />
        </Card>
      </Screen>
    );
  }

  const b = allowance.breakdown;
  const counted = accounts.filter((a) => a.eligible).length;
  // Everything with a due date that the daily amount must leave room for:
  // essential bills, plus money you borrowed and must repay by then.
  const dueDates = [
    ...obligations
      .filter((o) => o.status === 'open' && o.essential && o.dueOn <= horizon)
      .map((o) => o.dueOn),
    ...debts
      .filter((d) => d.direction === 'borrowed' && d.outstandingMinor > 0 && d.dueOn !== null && d.dueOn <= horizon)
      .map((d) => d.dueOn as string),
  ];
  const bills = dueDates;
  const overdue = dueDates.filter((d) => d < today).length;

  return (
    <Screen>
      <BackHeader title={`How ${money(allowance.perDayMinor)} is worked out`} />

      <Card>
        <Row
          title="Cash you have"
          subtitle={`${counted} ${counted === 1 ? 'account' : 'accounts'} counted`}
          right={<Amount>{money(b.availableMinor)}</Amount>}
        />
        <Row
          title="Bills and repayments due"
          subtitle={
            bills.length === 0
              ? `None due by ${shortDate(horizon)}`
              : `${bills.length} due by ${shortDate(horizon)}${overdue ? `, ${overdue} overdue` : ''}`
          }
          right={<Amount>{money(-b.obligationsMinor)}</Amount>}
        />
        <Row
          title="Essentials still to buy"
          subtitle="Food, transport and the like"
          right={<Amount>{money(-b.essentialsMinor)}</Amount>}
        />
        <Row
          title="Protected savings"
          subtitle={
            goals.length === 0
              ? 'No savings goals yet'
              : `${goals.length} ${goals.length === 1 ? 'goal' : 'goals'}, still in your accounts`
          }
          right={<Amount>{money(-b.reservesMinor)}</Amount>}
        />
        <Row
          title="Safety buffer"
          subtitle={
            b.bufferMinor > 0
              ? 'Your cushion for surprises, left unplanned'
              : 'No cushion set. Add one in Settings'
          }
          right={<Amount>{money(-b.bufferMinor)}</Amount>}
          last
        />
      </Card>

      <View style={local.result}>
        <View style={local.line}>
          <Text style={local.text}>{b.poolMinor < 0 ? 'Short by' : 'Left to spend freely'}</Text>
          <Text style={local.value}>{money(Math.abs(b.poolMinor))}</Text>
        </View>
        <View style={local.line}>
          <Text style={local.text}>Days it must last</Text>
          <Text style={local.value}>÷ {b.days}</Text>
        </View>
        <View style={[local.line, local.total]}>
          <Text style={[local.text, { fontWeight: '700', fontSize: 16 }]}>Safe to spend per day</Text>
          <Text style={[local.value, { fontSize: 28 }]}>{money(allowance.perDayMinor)}</Text>
        </View>
      </View>

      <Note>
        Covers today ({shortDate(today)}) through {shortDate(horizon)}, the day before payday. Your next
        pay is not counted until you record it. This is an estimate from what you entered, not a
        guarantee.
      </Note>

      <Button label="Change these numbers" variant="secondary" onPress={() => router.push('/settings')} />
    </Screen>
  );
}

const local = themedStyles(() => ({
  result: { backgroundColor: colors.primaryDark, borderRadius: radius.lg, padding: space.lg, gap: space.md },
  line: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  total: { paddingTop: space.md, borderTopWidth: 1, borderTopColor: colors.primaryLine },
  text: { color: colors.white, fontSize: 15 },
  value: { color: colors.white, fontSize: 18, fontWeight: '700', fontVariant: ['tabular-nums'] },
}));
