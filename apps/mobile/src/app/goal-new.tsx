import { addDays, parseToMinor } from '@lifepocket/financial-engine';
import { useState } from 'react';

import * as repo from '@/db/repo';
import { DateField } from '@/date-field';
import { dateError } from '@/format';
import { useLedger } from '@/state/ledger';
import { BackHeader, Button, Field, Note, Screen, useGoBack } from '@/ui';

export default function NewGoalScreen() {
  const { settings, today, mutate } = useLedger();
  const goBack = useGoBack();
  const [name, setName] = useState('');
  const [target, setTarget] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);

  const targetMinor = parseToMinor(target, settings.currency);
  const date = targetDate.trim();
  const errors = {
    name: name.trim() ? null : 'Give the goal a name',
    target: targetMinor === null || targetMinor <= 0 ? 'Enter a target greater than zero' : null,
    date: date === '' ? null : (dateError(date) ?? (date <= today ? 'Pick a date after today' : null)),
  };

  async function save() {
    setSubmitted(true);
    if (errors.name || errors.target || errors.date || saving || targetMinor === null) return;
    setSaving(true);
    try {
      await mutate((db) => repo.addGoal(db, { name, targetMinor, targetDate: date || null }));
      goBack();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen footer={<Button label={saving ? 'Saving…' : 'Create goal'} onPress={save} disabled={saving} />}>
      <BackHeader title="New savings goal" />
      <Field
        label="What are you saving for"
        value={name}
        onChangeText={setName}
        placeholder="Emergency fund"
        maxLength={60}
        error={submitted ? errors.name : null}
      />
      <Field
        label={`Target (${settings.currency})`}
        value={target}
        onChangeText={setTarget}
        placeholder="0"
        keyboardType="decimal-pad"
        error={submitted ? errors.target : null}
      />
      <DateField
        label="Target date (optional)"
        value={targetDate}
        onChange={setTargetDate}
        today={today}
        min={addDays(today, 1)}
        optional
        error={submitted ? errors.date : null}
      />
      <Note>
        After creating the goal you choose how much to reserve. Reserved money stays in your accounts
        but is held back from your daily amount.
      </Note>
    </Screen>
  );
}
