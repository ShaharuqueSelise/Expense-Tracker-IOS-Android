import { parseToMinor } from '@lifepocket/financial-engine';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import * as repo from '@/db/repo';
import { monthLabel } from '@/format';
import { useLedger } from '@/state/ledger';
import { BackHeader, Button, Chips, Field, Note, Screen, useGoBack } from '@/ui';

/** Minor units back to a plain editable string, e.g. 600000 -> "6000". */
const toInput = (text: string) => text.replace(/[^\d.]/g, '');

export default function BudgetScreen() {
  const params = useLocalSearchParams<{ categoryId?: string }>();
  const { categories, budgets, settings, today, mutate, money } = useLedger();
  const goBack = useGoBack();

  const expenseCategories = categories.filter((c) => c.direction === 'expense');
  const firstFree = expenseCategories.find((c) => !budgets.some((b) => b.categoryId === c.id));
  const [categoryId, setCategoryId] = useState(
    params.categoryId ?? firstFree?.id ?? expenseCategories[0]?.id ?? '',
  );
  const existing = budgets.find((b) => b.categoryId === categoryId);
  const [limit, setLimit] = useState(existing ? toInput(money(existing.limitMinor)) : '');
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);

  const limitMinor = parseToMinor(limit, settings.currency);
  const error = limitMinor === null || limitMinor <= 0 ? 'Enter a monthly limit greater than zero' : null;

  function pick(id: string) {
    setCategoryId(id);
    const current = budgets.find((b) => b.categoryId === id);
    setLimit(current ? toInput(money(current.limitMinor)) : '');
    setSubmitted(false);
  }

  async function run(value: number | null) {
    if (saving) return;
    setSaving(true);
    try {
      await mutate((db) => repo.setBudget(db, categoryId, value));
      goBack();
    } finally {
      setSaving(false);
    }
  }

  function save() {
    setSubmitted(true);
    if (error || limitMinor === null) return;
    void run(limitMinor);
  }

  return (
    <Screen
      footer={
        <>
          <Button label={saving ? 'Saving…' : 'Save budget'} onPress={save} disabled={saving} />
          {existing ? (
            <Button label="Remove this budget" variant="danger" small disabled={saving} onPress={() => void run(null)} />
          ) : null}
        </>
      }>
      <BackHeader title={existing ? 'Edit budget' : 'New budget'} />
      <Chips
        label="Category"
        options={expenseCategories.map((c) => ({ value: c.id, label: c.name }))}
        value={categoryId}
        onChange={pick}
      />
      <Field
        label={`Monthly limit (${settings.currency})`}
        value={limit}
        onChangeText={setLimit}
        placeholder="0"
        keyboardType="decimal-pad"
        error={submitted ? error : null}
      />
      {existing ? (
        <Note>
          {money(existing.usedMinor)} spent in {monthLabel(today.slice(0, 7))} so far.
        </Note>
      ) : null}
      <Note>
        The limit applies to every month. A budget only tracks spending; it does not change your daily
        amount.
      </Note>
    </Screen>
  );
}
