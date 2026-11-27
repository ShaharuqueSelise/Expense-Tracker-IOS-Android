import {
  addDays,
  addMonths,
  deadlineAfterMonths,
  minorToDecimal,
  monthsToReach,
  parseToMinor,
  savingsPlan,
  wholeUnit,
} from '@lifepocket/financial-engine';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { DateField } from '@/date-field';
import * as manage from '@/db/manage';
import * as repo from '@/db/repo';
import { monthLabel, shortDate } from '@/format';
import { useLedger } from '@/state/ledger';
import { colors, space } from '@/theme';
import {
  Amount,
  BackHeader,
  Button,
  Card,
  Chips,
  Field,
  Muted,
  Note,
  Screen,
  SectionTitle,
  styles as ui,
  useGoBack,
} from '@/ui';

type Timeline = 'none' | '3' | '6' | '12' | 'date';

const TIMELINES: { value: Timeline; label: string }[] = [
  { value: 'none', label: 'No deadline' },
  { value: '3', label: '3 months' },
  { value: '6', label: '6 months' },
  { value: '12', label: '1 year' },
  { value: 'date', label: 'Pick a date' },
];

/** Suggestions that fill the name in one tap. */
const IDEAS = ['Emergency fund', 'New phone', 'Eid', 'Travel', 'Tuition'];

/** Create a goal, or with `?id=` change one. */
export default function GoalFormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { goals, settings, today, mutate, money } = useLedger();
  const goBack = useGoBack();
  const router = useRouter();
  const existing = id ? goals.find((g) => g.id === id) : undefined;

  const [name, setName] = useState(existing?.name ?? '');
  const [target, setTarget] = useState(
    existing ? minorToDecimal(existing.targetMinor, settings.currency).replace(/\.0+$/, '') : '',
  );
  const [timeline, setTimeline] = useState<Timeline>(existing?.targetDate ? 'date' : 'none');
  const [pickedDate, setPickedDate] = useState<string>(existing?.targetDate ?? '');
  const [monthly, setMonthly] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  if (id && !existing) {
    return (
      <Screen>
        <BackHeader title="Savings goal" />
        <Card style={{ padding: space.lg }}>
          <Muted>This goal no longer exists.</Muted>
        </Card>
      </Screen>
    );
  }

  const targetMinor = parseToMinor(target, settings.currency);
  const reservedMinor = existing?.reservedMinor ?? 0;
  // A preset means that many monthly payments, this month being the first, so
  // the deadline is the last day of the final month.
  const targetDate =
    timeline === 'none'
      ? null
      : timeline === 'date'
        ? pickedDate || null
        : deadlineAfterMonths(today, Number(timeline));

  const errors = {
    name: name.trim() ? null : 'Give the goal a name',
    target:
      targetMinor === null || targetMinor <= 0
        ? 'Enter a target greater than zero'
        : targetMinor < reservedMinor
          ? `You have already reserved ${money(reservedMinor)}. The target cannot be less than that.`
          : null,
    date: timeline === 'date' && !pickedDate ? 'Choose a date' : null,
  };
  const valid = !errors.name && !errors.target && !errors.date;

  const validTarget = targetMinor !== null && targetMinor > 0 && targetMinor >= reservedMinor ? targetMinor : null;
  const plan =
    validTarget !== null && targetDate
      ? savingsPlan({
          targetMinor: validTarget,
          reservedMinor,
          today,
          targetDate,
          startedOn: existing?.startedOn,
          roundToMinor: wholeUnit(settings.currency),
        })
      : null;

  // With no deadline, a monthly amount tells the user when they would get there.
  const monthlyMinor = parseToMinor(monthly, settings.currency);
  const reach =
    timeline === 'none' && validTarget !== null && monthlyMinor !== null && monthlyMinor > 0
      ? monthsToReach({ targetMinor: validTarget, reservedMinor, perMonthMinor: monthlyMinor, today })
      : null;

  async function save() {
    setSubmitted(true);
    if (!valid || saving || targetMinor === null) return;
    setSaving(true);
    setFailure(null);
    try {
      const values = { name, targetMinor, targetDate };
      await mutate((db) => (existing ? manage.updateGoal(db, existing.id, values) : repo.addGoal(db, values)));
      goBack();
    } catch (e) {
      setFailure(e instanceof Error ? e.message : 'Could not save. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen
      footer={
        <>
          {failure ? <Text style={ui.error}>{failure}</Text> : null}
          <Button
            label={saving ? 'Saving…' : existing ? 'Save changes' : 'Create goal'}
            onPress={save}
            disabled={saving}
          />
        </>
      }>
      <BackHeader title={existing ? 'Edit goal' : 'New savings goal'} />

      <Field
        label="What are you saving for"
        value={name}
        onChangeText={setName}
        placeholder="Emergency fund"
        maxLength={60}
        error={submitted ? errors.name : null}
      />
      {existing ? null : (
        <Chips options={IDEAS.map((idea) => ({ value: idea, label: idea }))} value={name} onChange={setName} />
      )}

      <Field
        label={`How much do you need (${settings.currency})`}
        value={target}
        onChangeText={setTarget}
        placeholder="0"
        keyboardType="decimal-pad"
        error={submitted || (target !== '' && errors.target?.startsWith('You have')) ? errors.target : null}
      />

      <Chips label="When do you need it" options={TIMELINES} value={timeline} onChange={setTimeline} />
      {timeline === 'date' ? (
        <DateField
          label="Target date"
          value={pickedDate}
          onChange={setPickedDate}
          today={today}
          min={addDays(today, 1)}
          error={submitted ? errors.date : null}
        />
      ) : null}

      {plan && targetDate ? (
        <Card style={{ padding: space.lg, gap: space.md }}>
          <SectionTitle>Your plan</SectionTitle>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.sm, flexWrap: 'wrap' }}>
            <Amount style={{ fontSize: 28, color: colors.link }}>{money(plan.perMonthMinor)}</Amount>
            <Muted>
              a month for {plan.months} {plan.months === 1 ? 'month' : 'months'}
            </Muted>
          </View>
          <Muted>
            That is about {money(plan.perWeekMinor)} a week, to have {money(validTarget ?? 0)} by{' '}
            {shortDate(targetDate)}.
            {reservedMinor > 0 ? ` You already have ${money(reservedMinor)} set aside.` : ''}
          </Muted>
        </Card>
      ) : null}

      {timeline === 'none' ? (
        <Card style={{ padding: space.lg, gap: space.md }}>
          <SectionTitle>Not sure about a date?</SectionTitle>
          <Field
            label={`What could you put aside each month (${settings.currency})`}
            value={monthly}
            onChangeText={setMonthly}
            placeholder="0"
            keyboardType="decimal-pad"
          />
          {reach ? (
            <>
              <Muted>
                At that pace you would reach it in {monthLabel(reach.finishMonth)}, after {reach.months}{' '}
                {reach.months === 1 ? 'month' : 'months'}.
              </Muted>
              <Button
                label={`Use ${monthLabel(reach.finishMonth)} as my deadline`}
                variant="secondary"
                small
                onPress={() => {
                  // The last day of that month, so the monthly amounts line up.
                  setPickedDate(addDays(addMonths(`${reach.finishMonth}-01`, 1), -1));
                  setTimeline('date');
                }}
              />
            </>
          ) : (
            <Muted>Enter an amount to see when you would get there.</Muted>
          )}
        </Card>
      ) : null}

      <Note>
        {existing
          ? 'Changing the target or date only changes the plan. Money you have already reserved stays reserved.'
          : 'After creating the goal you choose how much to reserve. Reserved money stays in your accounts but is held back from your daily amount.'}
      </Note>
      {existing ? null : (
        <Button label="See all my goals" variant="ghost" small onPress={() => router.replace('/goals')} />
      )}
    </Screen>
  );
}
