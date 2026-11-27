import { parseToMinor } from '@lifepocket/financial-engine';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import * as repo from '@/db/repo';
import { dueLabel } from '@/format';
import { useLedger } from '@/state/ledger';
import { colors, space } from '@/theme';
import { Amount, BackHeader, Button, Card, Chips, Field, Muted, Note, Screen, styles as ui, useGoBack } from '@/ui';

export default function PayBillScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { obligations, accounts, categories, settings, today, mutate, money } = useLedger();
  const goBack = useGoBack();
  const router = useRouter();
  const bill = obligations.find((o) => o.id === id);

  const [amount, setAmount] = useState(() =>
    bill ? money(bill.expectedMinor).replace(/[^\d.]/g, '') : '',
  );
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? '');
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  if (!bill || bill.status !== 'open') {
    return (
      <Screen>
        <BackHeader title="Bill" />
        <Card style={{ padding: space.lg }}>
          <Muted>{bill ? 'This bill is already settled.' : 'This bill no longer exists.'}</Muted>
        </Card>
      </Screen>
    );
  }

  const due = dueLabel(bill.dueOn, today);
  const amountMinor = parseToMinor(amount, settings.currency);
  const amountError = amountMinor === null || amountMinor <= 0 ? 'Enter the amount you paid' : null;
  const billsCategory =
    categories.find((c) => c.direction === 'expense' && c.name === 'Bills') ??
    categories.find((c) => c.direction === 'expense');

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

  function pay() {
    setSubmitted(true);
    if (amountError || amountMinor === null) return;
    void run((db) =>
      repo.payObligation(db, {
        obligationId: bill!.id,
        amountMinor,
        accountId,
        categoryId: billsCategory?.id ?? null,
        paidOn: today,
      }),
    );
  }

  return (
    <Screen
      footer={
        <>
          {failure ? <Text style={[ui.error]}>{failure}</Text> : null}
          <Button label={saving ? 'Saving…' : 'Mark paid and add expense'} onPress={pay} disabled={saving} />
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            <View style={{ flex: 1 }}>
              <Button
                label="Skip this one"
                variant="secondary"
                small
                disabled={saving}
                onPress={() => void run((db) => repo.setObligationStatus(db, bill.id, 'skipped'))}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                label={bill.seriesId ? 'Delete this one' : 'Delete bill'}
                variant="danger"
                small
                disabled={saving}
                onPress={() => void run((db) => repo.deleteObligation(db, bill.id))}
              />
            </View>
          </View>
          {bill.seriesId && bill.recurrence ? (
            <Button
              label="Stop repeating"
              variant="ghost"
              small
              disabled={saving}
              onPress={() => void run((db) => repo.stopSeries(db, bill.seriesId!, bill.dueOn))}
            />
          ) : null}
        </>
      }>
      <BackHeader
        title="Mark bill paid"
        right={
          <Button
            label="Edit"
            variant="ghost"
            small
            onPress={() => router.push({ pathname: '/bill-edit', params: { id: bill.id } })}
          />
        }
      />

      <Card style={{ padding: space.lg, flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={{ fontSize: 17, fontWeight: '700', color: colors.ink }}>{bill.title}</Text>
          <Text style={[ui.muted, due.overdue && ui.warnText]}>{due.text}</Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Muted>Expected</Muted>
          <Amount style={{ fontSize: 18 }}>{money(bill.expectedMinor)}</Amount>
        </View>
      </Card>

      <Field
        label={`Amount you actually paid (${settings.currency})`}
        value={amount}
        onChangeText={setAmount}
        keyboardType="decimal-pad"
        error={submitted ? amountError : null}
      />

      <Chips
        label="Paid from"
        options={accounts.map((a) => ({ value: a.id, label: `${a.name} · ${money(a.balanceMinor)}` }))}
        value={accountId}
        onChange={setAccountId}
      />

      <Note>
        This adds one expense{billsCategory ? ` under ${billsCategory.name}` : ''} dated today and marks
        the bill as paid. Deleting that expense later reopens the bill.
      </Note>
    </Screen>
  );
}
