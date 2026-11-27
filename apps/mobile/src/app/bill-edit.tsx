import { minorToDecimal, parseToMinor } from '@lifepocket/financial-engine';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';

import { DateField } from '@/date-field';
import * as manage from '@/db/manage';
import { shortDate } from '@/format';
import { useLedger } from '@/state/ledger';
import { space } from '@/theme';
import { BackHeader, Button, Card, Chips, Field, Muted, Note, Screen, styles as ui, useGoBack } from '@/ui';

type Scope = 'one' | 'future';

export default function EditBillScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { obligations, settings, today, mutate } = useLedger();
  const goBack = useGoBack();
  const bill = obligations.find((o) => o.id === id);

  const [title, setTitle] = useState(bill?.title ?? '');
  const [amount, setAmount] = useState(
    bill ? minorToDecimal(bill.expectedMinor, settings.currency).replace(/\.0+$/, '') : '',
  );
  const [dueOn, setDueOn] = useState<string>(bill?.dueOn ?? today);
  const [essential, setEssential] = useState<'yes' | 'no'>(bill?.essential === false ? 'no' : 'yes');
  const [scope, setScope] = useState<Scope>('one');
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  if (!bill || bill.status === 'paid') {
    return (
      <Screen>
        <BackHeader title="Edit bill" />
        <Card style={{ padding: space.lg }}>
          <Muted>
            {bill ? 'A paid bill cannot be changed. Edit its expense in Wallet instead.' : 'This bill no longer exists.'}
          </Muted>
        </Card>
      </Screen>
    );
  }

  // Part of a series that is still running: offer to change the later ones too.
  const repeating = bill.seriesId !== null && bill.recurrence !== null;
  const amountMinor = parseToMinor(amount, settings.currency);
  const errors = {
    title: title.trim() ? null : 'Give the bill a name',
    amount: amountMinor === null || amountMinor <= 0 ? 'Enter the expected cost' : null,
    dueOn: dueOn === '' ? 'Choose a date' : null,
  };
  const valid = !errors.title && !errors.amount && !errors.dueOn;

  async function save() {
    setSubmitted(true);
    if (!valid || saving || amountMinor === null) return;
    setSaving(true);
    setFailure(null);
    const changes = { title, expectedMinor: amountMinor, essential: essential === 'yes' };
    try {
      await mutate((db) =>
        repeating && scope === 'future'
          ? manage.updateSeriesFrom(db, bill!.seriesId as string, bill!.dueOn, changes)
          : manage.updateObligation(db, bill!.id, { ...changes, dueOn: repeating ? bill!.dueOn : dueOn }),
      );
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
          <Button label={saving ? 'Saving…' : 'Save changes'} onPress={save} disabled={saving} />
        </>
      }>
      <BackHeader title="Edit bill" />
      <Field
        label="What is it for"
        value={title}
        onChangeText={setTitle}
        maxLength={80}
        error={submitted ? errors.title : null}
      />
      <Field
        label={`Expected cost (${settings.currency})`}
        value={amount}
        onChangeText={setAmount}
        keyboardType="decimal-pad"
        error={submitted ? errors.amount : null}
      />
      {repeating ? (
        <Muted>Due {shortDate(bill.dueOn)}. A repeating bill keeps its dates; stop it and add a new one to move them.</Muted>
      ) : (
        <DateField
          label="Due date"
          value={dueOn}
          onChange={setDueOn}
          today={today}
          error={submitted ? errors.dueOn : null}
        />
      )}
      <Chips
        label="Must it be paid?"
        options={[
          { value: 'yes', label: 'Yes, essential' },
          { value: 'no', label: 'Optional' },
        ]}
        value={essential}
        onChange={setEssential}
      />
      {repeating ? (
        <>
          <Chips
            label="Change"
            options={[
              { value: 'one', label: 'Only this one' },
              { value: 'future', label: 'This and later ones' },
            ]}
            value={scope}
            onChange={setScope}
          />
          <Note>
            {scope === 'one'
              ? `Only the bill due ${shortDate(bill.dueOn)} changes.`
              : `The bill due ${shortDate(bill.dueOn)} and every later one change. Earlier and paid bills stay as they were.`}
          </Note>
        </>
      ) : null}
    </Screen>
  );
}
