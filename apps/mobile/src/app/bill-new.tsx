import { type SeriesRecurrence, addDays, parseToMinor } from '@lifepocket/financial-engine';
import { useState } from 'react';

import * as repo from '@/db/repo';
import { DateField } from '@/date-field';
import { dateError } from '@/format';
import { useLedger } from '@/state/ledger';
import { BackHeader, Button, Chips, Field, Note, Screen, useGoBack } from '@/ui';

export default function NewBillScreen() {
  const { settings, today, mutate } = useLedger();
  const goBack = useGoBack();

  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [dueOn, setDueOn] = useState<string>(addDays(today, 1));
  const [essential, setEssential] = useState<'yes' | 'no'>('yes');
  const [repeats, setRepeats] = useState<'none' | SeriesRecurrence>('none');
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);

  const amountMinor = parseToMinor(amount, settings.currency);
  const errors = {
    title: title.trim() ? null : 'Give the bill a name',
    amount: amountMinor === null || amountMinor <= 0 ? 'Enter the expected cost' : null,
    dueOn: dateError(dueOn.trim()),
  };
  const valid = !errors.title && !errors.amount && !errors.dueOn;

  async function save() {
    setSubmitted(true);
    if (!valid || saving || amountMinor === null) return;
    setSaving(true);
    try {
      await mutate((db) =>
        repeats === 'none'
          ? repo.addObligation(db, {
              title,
              expectedMinor: amountMinor,
              dueOn: dueOn.trim(),
              essential: essential === 'yes',
            })
          : repo.addSeries(db, {
              title,
              expectedMinor: amountMinor,
              essential: essential === 'yes',
              recurrence: repeats,
              startOn: dueOn.trim(),
            }),
      );
      goBack();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen footer={<Button label={saving ? 'Saving…' : 'Add bill'} onPress={save} disabled={saving} />}>
      <BackHeader title="New bill" />
      <Field
        label="What is it for"
        value={title}
        onChangeText={setTitle}
        placeholder="Internet"
        maxLength={80}
        error={submitted ? errors.title : null}
      />
      <Field
        label={`Expected cost (${settings.currency})`}
        value={amount}
        onChangeText={setAmount}
        placeholder="0"
        keyboardType="decimal-pad"
        error={submitted ? errors.amount : null}
      />
      <DateField
        label={repeats === 'none' ? 'Due date' : 'First due date'}
        value={dueOn}
        onChange={setDueOn}
        today={today}
        error={submitted ? errors.dueOn : null}
      />
      <Chips
        label="Repeats"
        options={[
          { value: 'none', label: 'One time' },
          { value: 'weekly', label: 'Weekly' },
          { value: 'monthly', label: 'Monthly' },
        ]}
        value={repeats}
        onChange={setRepeats}
      />
      {repeats === 'monthly' && /-(29|30|31)$/.test(dueOn.trim()) ? (
        <Note>In shorter months this bill falls on the last day of the month.</Note>
      ) : null}
      <Chips
        label="Must it be paid?"
        options={[
          { value: 'yes', label: 'Yes, essential' },
          { value: 'no', label: 'Optional' },
        ]}
        value={essential}
        onChange={setEssential}
      />
      <Note>
        Essential bills due before payday are held back from your daily amount. Optional ones only show
        as reminders.
      </Note>
    </Screen>
  );
}
