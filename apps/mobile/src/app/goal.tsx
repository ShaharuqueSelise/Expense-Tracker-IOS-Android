import { monthOf, parseToMinor, savingsPlan, wholeUnit } from '@lifepocket/financial-engine';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, Text, View } from 'react-native';

import * as repo from '@/db/repo';
import { monthLabel, shortDate } from '@/format';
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
  SectionTitle,
  styles as ui,
  useGoBack,
} from '@/ui';

/** Months of the plan shown before "and N more". */
const SCHEDULE_PREVIEW = 6;

export default function GoalScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { goals, settings, today, unreservedMinor, reserveShortfallMinor, mutate, money } = useLedger();
  const goBack = useGoBack();
  const router = useRouter();
  const goal = goals.find((g) => g.id === id);

  const [amount, setAmount] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showAll, setShowAll] = useState(false);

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
  const done = left === 0;
  const plan = goal.targetDate
    ? savingsPlan({
        targetMinor: goal.targetMinor,
        reservedMinor: goal.reservedMinor,
        today,
        targetDate: goal.targetDate,
        startedOn: goal.startedOn,
        roundToMinor: wholeUnit(settings.currency),
      })
    : null;
  const datePassed = goal.targetDate !== null && plan === null && !done;
  const thisMonth = plan?.schedule[0];
  const schedule = plan ? (showAll ? plan.schedule : plan.schedule.slice(0, SCHEDULE_PREVIEW)) : [];

  /** Reserve (positive) or release (negative) an amount, with the same checks either way. */
  async function change(deltaMinor: number) {
    if (busy) return;
    if (deltaMinor > 0 && deltaMinor > unreservedMinor) {
      setMessage(
        unreservedMinor === 0
          ? 'All your cash is already reserved or spent.'
          : `Only ${money(unreservedMinor)} of your cash is still free to reserve.`,
      );
      return;
    }
    if (deltaMinor < 0 && -deltaMinor > goal!.reservedMinor) {
      setMessage(`Only ${money(goal!.reservedMinor)} is reserved for this goal.`);
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      await mutate((db) => repo.adjustGoalReserve(db, goal!.id, deltaMinor));
      setAmount('');
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Could not save. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  function typed(direction: 1 | -1) {
    if (amountMinor === null || amountMinor <= 0) {
      setMessage('Enter an amount greater than zero');
      return;
    }
    void change(direction * amountMinor);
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
      <BackHeader
        title={goal.name}
        right={
          <Button
            label="Edit"
            variant="ghost"
            small
            onPress={() => router.push({ pathname: '/goal-new', params: { id: goal.id } })}
          />
        }
      />

      <Card style={{ padding: space.lg, gap: space.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
          <Amount style={{ fontSize: 28 }}>{money(goal.reservedMinor)}</Amount>
          <Muted>of {money(goal.targetMinor)}</Muted>
        </View>
        <ProgressBar ratio={goal.reservedMinor / goal.targetMinor} />
        <Muted>
          {done ? 'Target reached.' : `${money(left)} to go`}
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

      {plan && !done ? (
        <Card delay={80} style={{ padding: space.lg, gap: space.md }}>
          <SectionTitle>Your plan</SectionTitle>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.sm, flexWrap: 'wrap' }}>
            <Amount style={{ fontSize: 28, color: colors.link }}>{money(plan.perMonthMinor)}</Amount>
            <Muted>
              a month for {plan.months} {plan.months === 1 ? 'month' : 'months'}
            </Muted>
          </View>
          <View style={{ flexDirection: 'row', gap: space.xl }}>
            <View>
              <Muted>Per week</Muted>
              <Amount>{money(plan.perWeekMinor)}</Amount>
            </View>
            <View>
              <Muted>Per day</Muted>
              <Amount>{money(plan.perDayMinor)}</Amount>
            </View>
          </View>
          {plan.thisMonthDone ? (
            // This month's share is already set aside: say so instead of asking again.
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
              <Ionicons name="checkmark-circle" size={22} color={colors.link} />
              <Text style={[ui.body, { flex: 1 }]}>
                {monthLabel(monthOf(today)).split(' ')[0]} is covered.
                {thisMonth ? ` Next: ${money(thisMonth.amountMinor)} in ${monthLabel(thisMonth.month).split(' ')[0]}.` : ''}
              </Text>
            </View>
          ) : thisMonth && thisMonth.amountMinor > 0 ? (
            <Button
              label={`Reserve ${money(thisMonth.amountMinor)} for ${monthLabel(thisMonth.month).split(' ')[0]}`}
              onPress={() => void change(thisMonth.amountMinor)}
              disabled={busy}
            />
          ) : null}
        </Card>
      ) : null}

      {plan && !done ? (
        <Card delay={140}>
          <View style={[ui.row, ui.rowBorder]}>
            <Text style={[ui.rowTitle, { flex: 1 }]}>Month by month</Text>
            <Muted>Total by then</Muted>
          </View>
          {schedule.map((m, i) => (
            <View
              key={m.month}
              style={[ui.row, i < schedule.length - 1 && ui.rowBorder, { justifyContent: 'space-between' }]}>
              <View style={{ flex: 1 }}>
                <Text style={ui.rowTitle}>
                  {monthLabel(m.month)}
                  {m.month === monthOf(today) ? ' · now' : ''}
                </Text>
                <Muted>Put aside {money(m.amountMinor)}</Muted>
              </View>
              <Amount>{money(m.totalMinor)}</Amount>
            </View>
          ))}
          {plan.schedule.length > SCHEDULE_PREVIEW ? (
            <View style={{ padding: space.sm }}>
              <Button
                label={showAll ? 'Show fewer' : `Show all ${plan.schedule.length} months`}
                variant="ghost"
                small
                onPress={() => setShowAll((v) => !v)}
              />
            </View>
          ) : null}
        </Card>
      ) : null}

      {datePassed ? (
        <Card style={{ padding: space.lg, gap: space.md, borderColor: colors.warn, borderWidth: 1.5 }}>
          <Text style={[ui.muted, ui.warnText]}>
            The date for this goal has passed with {money(left)} still to go.
          </Text>
          <Button
            label="Set a new date"
            variant="secondary"
            small
            onPress={() => router.push({ pathname: '/goal-new', params: { id: goal.id } })}
          />
        </Card>
      ) : null}

      {!goal.targetDate && !done ? (
        <Card delay={80} style={{ padding: space.lg, gap: space.md }}>
          <SectionTitle>Want a monthly plan?</SectionTitle>
          <Muted>Add a date and LifePocket works out how much to put aside each month.</Muted>
          <Button
            label="Add a date"
            variant="secondary"
            small
            onPress={() => router.push({ pathname: '/goal-new', params: { id: goal.id } })}
          />
        </Card>
      ) : null}

      <SectionTitle>Reserve or release another amount</SectionTitle>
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
          <Button label="Reserve" onPress={() => typed(1)} disabled={busy} />
        </View>
        <View style={{ flex: 1 }}>
          <Button label="Release" variant="secondary" onPress={() => typed(-1)} disabled={busy} />
        </View>
      </View>

      <Note>
        Reserving does not move money. It stays in your accounts and is held back from Safe to Spend
        until you release it.
      </Note>
    </Screen>
  );
}
