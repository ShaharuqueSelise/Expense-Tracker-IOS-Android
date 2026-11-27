import { minorToDecimal, parseToMinor } from '@lifepocket/financial-engine';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, Text, TextInput, View } from 'react-native';

import { DateField } from '@/date-field';
import * as repo from '@/db/repo';
import { useLedger } from '@/state/ledger';
import { colors, space, themedStyles } from '@/theme';
import { BackHeader, Button, Card, Chips, Field, Muted, Screen, useGoBack } from '@/ui';

type Kind = 'expense' | 'income' | 'transfer';

const KINDS: { value: Kind; label: string }[] = [
  { value: 'expense', label: 'Expense' },
  { value: 'income', label: 'Income' },
  { value: 'transfer', label: 'Transfer' },
];

const isEditable = (kind: string): kind is Kind =>
  kind === 'expense' || kind === 'income' || kind === 'transfer';

/**
 * Add an entry, or with `?id=` change or delete an existing one. The form is
 * the same either way; only the kind is fixed once an entry exists.
 */
export default function QuickAddScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { accounts, categories, transactions, settings, today, mutate, money } = useLedger();
  const goBack = useGoBack();

  const existing = id ? transactions.find((t) => t.id === id) : undefined;
  const editing = existing !== undefined && isEditable(existing.kind);

  const [kind, setKind] = useState<Kind>(editing ? (existing.kind as Kind) : 'expense');
  const [amount, setAmount] = useState(
    editing ? minorToDecimal(existing.amountMinor, settings.currency).replace(/\.0+$/, '') : '',
  );
  const [accountId, setAccountId] = useState(editing ? existing.accountId : (accounts[0]?.id ?? ''));
  const [toAccountId, setToAccountId] = useState<string | null>(editing ? (existing.toAccountId ?? null) : null);
  const [categoryId, setCategoryId] = useState<string | null>(editing ? (existing.categoryId ?? null) : null);
  const [occurredOn, setOccurredOn] = useState<string>(editing ? existing.occurredOn : today);
  const [note, setNote] = useState(editing ? (existing.note ?? '') : '');
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  // Opened with an id that is gone, or that is not a plain entry.
  if (id && !editing) {
    return (
      <Screen>
        <BackHeader title="Entry" />
        <Card style={{ padding: space.lg }}>
          <Muted>
            {existing
              ? 'This entry belongs to a loan or an opening balance and cannot be edited here.'
              : 'This entry no longer exists.'}
          </Muted>
        </Card>
      </Screen>
    );
  }

  const amountMinor = parseToMinor(amount, settings.currency);
  const kindCategories = categories.filter((c) => c.direction === (kind === 'income' ? 'income' : 'expense'));
  const otherAccounts = accounts.filter((a) => a.id !== accountId);
  const selectedCategory = kindCategories.some((c) => c.id === categoryId) ? categoryId : null;
  const selectedTo = otherAccounts.some((a) => a.id === toAccountId) ? toAccountId : null;

  const errors = {
    amount: amountMinor === null || amountMinor <= 0 ? 'Enter an amount greater than zero' : null,
    category: kind !== 'transfer' && !selectedCategory ? 'Choose a category' : null,
    date: occurredOn === '' ? 'Choose a date' : null,
    to:
      kind !== 'transfer'
        ? null
        : otherAccounts.length === 0
          ? 'Add a second account in Wallet to make a transfer'
          : !selectedTo
            ? 'Choose where the money goes'
            : null,
  };
  const valid = !errors.amount && !errors.category && !errors.to && !errors.date;

  async function run(work: Parameters<typeof mutate>[0]) {
    if (saving) return;
    setSaving(true);
    setFailure(null);
    try {
      await mutate(work);
      goBack();
    } catch (e) {
      setFailure(e instanceof Error ? e.message : 'Could not save. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  function save() {
    setSubmitted(true);
    if (!valid || amountMinor === null) return;
    const values = {
      kind,
      amountMinor,
      accountId,
      toAccountId: kind === 'transfer' ? selectedTo : null,
      categoryId: kind === 'transfer' ? null : selectedCategory,
      occurredOn,
      note,
    };
    void run((db) =>
      editing ? repo.updateTransaction(db, existing.id, values) : repo.addTransaction(db, values),
    );
  }

  function confirmDelete() {
    if (!editing) return;
    const message = existing.obligationId
      ? 'This expense paid a bill. Deleting it will reopen that bill.'
      : 'This removes the entry and updates your balances.';
    const remove = () => void run((db) => repo.deleteTransaction(db, existing.id));
    if (Platform.OS === 'web') {
      if (globalThis.confirm?.(`Delete this entry? ${message}`)) remove();
      return;
    }
    Alert.alert('Delete this entry?', message, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: remove },
    ]);
  }

  return (
    <Screen
      footer={
        <>
          {failure ? <Text style={local.failure}>{failure}</Text> : null}
          <Button
            label={saving ? 'Saving…' : editing ? 'Save changes' : `Save ${kind}`}
            onPress={save}
            disabled={saving}
          />
          {editing ? (
            <Button label="Delete entry" variant="danger" small onPress={confirmDelete} disabled={saving} />
          ) : null}
        </>
      }>
      <BackHeader title={editing ? `Edit ${kind}` : 'Quick add'} />
      {editing ? null : <Chips options={KINDS} value={kind} onChange={setKind} />}

      <View style={local.amountBox}>
        <Muted>Amount ({settings.currency})</Muted>
        <TextInput
          accessibilityLabel="Amount"
          autoFocus={!editing}
          value={amount}
          onChangeText={setAmount}
          placeholder="0"
          placeholderTextColor={colors.inputLine}
          keyboardType="decimal-pad"
          style={local.amountInput}
        />
        {submitted && errors.amount ? <Text style={local.failure}>{errors.amount}</Text> : null}
      </View>

      <Chips
        label={kind === 'transfer' ? 'From' : 'Account'}
        options={accounts.map((a) => ({ value: a.id, label: `${a.name} · ${money(a.balanceMinor)}` }))}
        value={accountId}
        onChange={setAccountId}
      />

      {kind === 'transfer' ? (
        <View style={{ gap: 6 }}>
          <Chips
            label="To"
            options={otherAccounts.map((a) => ({ value: a.id, label: a.name }))}
            value={selectedTo}
            onChange={setToAccountId}
          />
          {(submitted || otherAccounts.length === 0) && errors.to ? (
            <Text style={local.failure}>{errors.to}</Text>
          ) : null}
        </View>
      ) : (
        <View style={{ gap: 6 }}>
          <Chips
            label="Category"
            options={kindCategories.map((c) => ({ value: c.id, label: c.name }))}
            value={selectedCategory}
            onChange={setCategoryId}
          />
          {submitted && errors.category ? <Text style={local.failure}>{errors.category}</Text> : null}
        </View>
      )}

      <DateField
        label="Date"
        value={occurredOn}
        onChange={setOccurredOn}
        today={today}
        max={today}
        error={submitted ? errors.date : null}
      />

      <Field label="Note (optional)" value={note} onChangeText={setNote} placeholder="Lunch" maxLength={120} />
    </Screen>
  );
}

const local = themedStyles(() => ({
  amountBox: { alignItems: 'center', gap: space.xs, paddingVertical: space.sm },
  amountInput: {
    fontSize: 48,
    fontWeight: '700',
    color: colors.ink,
    textAlign: 'center',
    minWidth: 160,
    minHeight: 64,
    fontVariant: ['tabular-nums'],
  },
  failure: { fontSize: 13, fontWeight: '600', color: colors.warnInk },
}));
