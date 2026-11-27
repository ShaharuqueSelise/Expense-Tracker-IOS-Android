import { savingsPlan, wholeUnit } from '@lifepocket/financial-engine';
import { useRouter } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { shortDate } from '@/format';
import { useLedger } from '@/state/ledger';
import { colors, space } from '@/theme';
import {
  Amount,
  BackHeader,
  Button,
  Card,
  Muted,
  Note,
  ProgressBar,
  Screen,
  SectionTitle,
  styles as ui,
} from '@/ui';

export default function GoalsScreen() {
  const { goals, settings, today, reservedMinor, unreservedMinor, reserveShortfallMinor, money } = useLedger();
  const router = useRouter();

  const rows = goals.map((goal) => ({
    goal,
    plan: goal.targetDate
      ? savingsPlan({
          targetMinor: goal.targetMinor,
          reservedMinor: goal.reservedMinor,
          today,
          targetDate: goal.targetDate,
          startedOn: goal.startedOn,
          roundToMinor: wholeUnit(settings.currency),
        })
      : null,
    overdue: goal.targetDate !== null && goal.targetDate < today && goal.reservedMinor < goal.targetMinor,
  }));
  // What is still to put aside this month across all dated goals.
  const monthlyTotal = rows.reduce(
    (sum, r) => sum + (r.plan && !r.plan.thisMonthDone ? r.plan.perMonthMinor : 0),
    0,
  );
  const anyPlan = rows.some((r) => r.plan !== null && r.plan.remainingMinor > 0);

  return (
    <Screen footer={<Button label="Add a goal" onPress={() => router.push('/goal-new')} />}>
      <BackHeader title="Savings goals" />

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Card style={{ flex: 1, padding: space.lg, gap: 4 }}>
          <Muted>Set aside so far</Muted>
          <Amount style={{ fontSize: 22 }}>{money(reservedMinor)}</Amount>
        </Card>
        <Card delay={60} style={{ flex: 1, padding: space.lg, gap: 4 }}>
          <Muted>Still to save this month</Muted>
          <Amount style={{ fontSize: 22 }}>
            {monthlyTotal > 0 ? money(monthlyTotal) : anyPlan ? 'All done' : '—'}
          </Amount>
        </Card>
      </View>

      {reserveShortfallMinor > 0 ? (
        <Card style={{ padding: space.lg, borderColor: colors.warn, borderWidth: 1.5 }}>
          <Text style={[ui.muted, ui.warnText]}>
            Your goals hold {money(reserveShortfallMinor)} more than the cash you have. Release some, or
            top up your accounts.
          </Text>
        </Card>
      ) : null}

      {goals.length === 0 ? (
        <Card style={{ padding: space.lg, gap: space.sm }}>
          <SectionTitle>No goals yet</SectionTitle>
          <Muted>
            Pick something to save for and, if you like, a date. LifePocket works out how much to put
            aside each month and holds that money back from your daily spending.
          </Muted>
        </Card>
      ) : (
        rows.map(({ goal, plan, overdue }, i) => {
          const done = goal.reservedMinor >= goal.targetMinor;
          return (
            <Pressable
              key={goal.id}
              accessibilityRole="button"
              accessibilityLabel={`${goal.name}, ${money(goal.reservedMinor)} of ${money(goal.targetMinor)}`}
              onPress={() => router.push({ pathname: '/goal', params: { id: goal.id } })}>
              <Card delay={100 + i * 60} style={{ padding: space.lg, gap: space.md }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
                  <Text style={[ui.rowTitle, { fontSize: 16, flex: 1 }]}>{goal.name}</Text>
                  <Muted>
                    {money(goal.reservedMinor)} of {money(goal.targetMinor)}
                  </Muted>
                </View>
                <ProgressBar ratio={goal.reservedMinor / goal.targetMinor} />
                <Text style={[ui.muted, overdue && ui.warnText]}>
                  {done
                    ? 'Target reached'
                    : overdue
                      ? `The date has passed (${shortDate(goal.targetDate as string)}). Open to set a new one.`
                      : plan
                        ? `${plan.thisMonthDone ? 'This month is covered. Then ' : ''}${money(plan.perMonthMinor)} a month until ${shortDate(goal.targetDate as string)}`
                        : 'No deadline. Open to add one and get a monthly plan.'}
                </Text>
              </Card>
            </Pressable>
          );
        })
      )}

      <Note>
        {money(unreservedMinor)} of your cash is not reserved for any goal. Reserved money stays in your
        accounts; it is only held back from your daily amount.
      </Note>
    </Screen>
  );
}
