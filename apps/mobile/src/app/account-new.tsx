import { parseToMinor } from '@lifepocket/financial-engine';
import { useState } from 'react';

import * as repo from '@/db/repo';
import { useLedger } from '@/state/ledger';
import { BackHeader, Button, Chips, Field, Screen, useGoBack } from '@/ui';

const TYPES: { value: repo.AccountType; label: string }[] = [
  { value: 'cash', label: 'Cash' },
  { value: 'bank', label: 'Bank' },
  { value: 'mobile_wallet', label: 'Mobile wallet' },
];

export default function NewAccountScreen() {
  const { settings, today, mutate } = useLedger();
  const goBack = useGoBack();
  const [name, setName] = useState('');
  const [type, setType] = useState<repo.AccountType>('bank');
  const [opening, setOpening] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);

  const openingMinor = opening.trim() === '' ? 0 : parseToMinor(opening, settings.currency);
  const errors = {
    name: name.trim() ? null : 'Give the account a name',
    opening: openingMinor === null ? 'Enter a valid amount' : null,
  };

  async function save() {
    setSubmitted(true);
    if (errors.name || errors.opening || saving) return;
    setSaving(true);
    try {
      await mutate((db) => repo.addAccount(db, { name, type, openingMinor: openingMinor ?? 0, today }));
      goBack();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen footer={<Button label={saving ? 'Saving…' : 'Add account'} onPress={save} disabled={saving} />}>
      <BackHeader title="New account" />
      <Field
        label="Name"
        value={name}
        onChangeText={setName}
        placeholder="Bank account"
        maxLength={60}
        error={submitted ? errors.name : null}
      />
      <Chips label="Type" options={TYPES} value={type} onChange={setType} />
      <Field
        label={`Opening balance (${settings.currency})`}
        value={opening}
        onChangeText={setOpening}
        placeholder="0"
        keyboardType="decimal-pad"
        hint="What is in this account right now. It is not counted as income."
        error={submitted ? errors.opening : null}
      />
    </Screen>
  );
}
