import { parseToMinor } from '@lifepocket/financial-engine';
import { useState } from 'react';
import { Text } from 'react-native';

import * as debtsRepo from '@/db/debts';
import { DateField } from '@/date-field';
import { dateError } from '@/format';
import { useLedger } from '@/state/ledger';
import { BackHeader, Button, Chips, Field, Note, Screen, styles as ui, useGoBack } from '@/ui';

type What = 'money' | 'item';

export default function NewDebtScreen() {
  const { accounts, settings, today, mutate, money } = useLedger();
  const goBack = useGoBack();

  const [what, setWhat] = useState<What>('money');
  const [direction, setDirection] = useState<debtsRepo.DebtDirection>('lent');
  const [contact, setContact] = useState('');
  const [amount, setAmount] = useState('');
  const [itemName, setItemName] = useState('');
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? '');
  const [dueOn, setDueOn] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const amountMinor = parseToMinor(amount, settings.currency);
  const due = dueOn.trim();
  const errors = {
    contact: contact.trim() ? null : 'Add a name or nickname',
    amount: what === 'money' && (amountMinor === null || amountMinor <= 0) ? 'Enter the amount' : null,
    item: what === 'item' && !itemName.trim() ? 'Say what the item is' : null,
    due: due === '' ? null : dateError(due),
  };
  const valid = !errors.contact && !errors.amount && !errors.item && !errors.due;

  async function save() {
    setSubmitted(true);
    if (!valid || saving) return;
    setSaving(true);
    setFailure(null);
    try {
      await mutate((db) =>
        what === 'money'
          ? debtsRepo.addDebt(db, {
              direction,
              contactLabel: contact,
              principalMinor: amountMinor as number,
              accountId,
              startedOn: today,
              dueOn: due || null,
            })
          : debtsRepo.addDebtItem(db, {
              direction,
              contactLabel: contact,
              itemName,
              startedOn: today,
              dueOn: due || null,
            }),
      );
      goBack();
    } catch (e) {
      setFailure(e instanceof Error ? e.message : 'Could not save. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  const lent = direction === 'lent';

  return (
    <Screen
      footer={
        <>
          {failure ? <Text style={ui.error}>{failure}</Text> : null}
          <Button label={saving ? 'Saving…' : 'Save'} onPress={save} disabled={saving} />
        </>
      }>
      <BackHeader title="Borrow or lend" />
      <Chips
        label="What"
        options={[
          { value: 'money', label: 'Money' },
          { value: 'item', label: 'An item' },
        ]}
        value={what}
        onChange={setWhat}
      />
      <Chips
        label="Which way"
        options={[
          { value: 'lent', label: 'I lent it' },
          { value: 'borrowed', label: 'I borrowed it' },
        ]}
        value={direction}
        onChange={setDirection}
      />
      <Field
        label={lent ? 'Who has it' : 'Who is it from'}
        value={contact}
        onChangeText={setContact}
        placeholder="A name or nickname"
        maxLength={60}
        error={submitted ? errors.contact : null}
      />
      {what === 'money' ? (
        <>
          <Field
            label={`Amount (${settings.currency})`}
            value={amount}
            onChangeText={setAmount}
            placeholder="0"
            keyboardType="decimal-pad"
            error={submitted ? errors.amount : null}
          />
          <Chips
            label={lent ? 'Taken from' : 'Added to'}
            options={accounts.map((a) => ({ value: a.id, label: `${a.name} · ${money(a.balanceMinor)}` }))}
            value={accountId}
            onChange={setAccountId}
          />
        </>
      ) : (
        <Field
          label="What is it"
          value={itemName}
          onChangeText={setItemName}
          placeholder="Power bank"
          maxLength={80}
          error={submitted ? errors.item : null}
        />
      )}
      <DateField
        label={what === 'money' ? 'Repay by (optional)' : 'Back by (optional)'}
        value={dueOn}
        onChange={setDueOn}
        today={today}
        optional
        error={submitted ? errors.due : null}
      />
      <Note>
        {what === 'item'
          ? 'Items are only a note to yourself. They do not affect your money.'
          : lent
            ? 'Your cash goes down by this amount today. It is not counted as spending.'
            : 'Your cash goes up by this amount today. It is not counted as income, and if you set a repay-by date before payday, the amount is held back from your daily spending.'}
      </Note>
    </Screen>
  );
}
