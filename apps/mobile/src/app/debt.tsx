import { parseToMinor } from '@lifepocket/financial-engine';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, View } from 'react-native';

import * as debtsRepo from '@/db/debts';
import { dueLabel, shortDate } from '@/format';
import { useLedger } from '@/state/ledger';
import { space } from '@/theme';
import {
  Amount,
  BackHeader,
  Button,
  Card,
  Chips,
  Field,
  Muted,
  Note,
  ProgressBar,
  Row,
  Screen,
  SectionTitle,
  useGoBack,
} from '@/ui';

export default function DebtScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { debts, accounts, settings, today, mutate, money } = useLedger();
  const goBack = useGoBack();
  const debt = debts.find((d) => d.id === id);

  const [amount, setAmount] = useState('');
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? '');
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!debt) {
    return (
      <Screen>
        <BackHeader title="Borrow and lend" />
        <Card style={{ padding: space.lg }}>
          <Muted>This record no longer exists.</Muted>
        </Card>
      </Screen>
    );
  }

  const lent = debt.direction === 'lent';
  const settled = debt.outstandingMinor === 0;
  const due = debt.dueOn ? dueLabel(debt.dueOn, today) : null;
  const amountMinor = parseToMinor(amount, settings.currency);

  async function repay() {
    if (busy) return;
    if (amountMinor === null || amountMinor <= 0) {
      setMessage('Enter an amount greater than zero');
      return;
    }
    if (amountMinor > debt!.outstandingMinor) {
      setMessage(`Only ${money(debt!.outstandingMinor)} is still owed.`);
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      await mutate((db) =>
        debtsRepo.addRepayment(db, { debtId: debt!.id, amountMinor, accountId, paidOn: today }),
      );
      setAmount('');
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Could not save. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  function confirmDelete() {
    const text =
      'This removes the record and every payment recorded for it, and puts your balances back as if it never happened.';
    const run = () =>
      void mutate((db) => debtsRepo.deleteDebt(db, debt!.id)).then(goBack, () =>
        setMessage('Could not delete. Please try again.'),
      );
    if (Platform.OS === 'web') {
      if (globalThis.confirm?.(`Delete this record? ${text}`)) run();
      return;
    }
    Alert.alert('Delete this record?', text, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: run },
    ]);
  }

  return (
    <Screen footer={<Button label="Delete record" variant="danger" small onPress={confirmDelete} />}>
      <BackHeader title={debt.contactLabel} />

      <Card style={{ padding: space.lg, gap: space.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
          <Amount style={{ fontSize: 28 }}>{money(debt.outstandingMinor)}</Amount>
          <Muted>{settled ? 'Settled' : lent ? 'owed to you' : 'you owe'}</Muted>
        </View>
        <ProgressBar ratio={debt.repaidMinor / debt.principalMinor} />
        <Muted>
          {lent ? 'Lent' : 'Borrowed'} {money(debt.principalMinor)} on {shortDate(debt.startedOn)} ·{' '}
          {money(debt.repaidMinor)} repaid
          {due && !settled ? ` · ${due.text}` : ''}
        </Muted>
      </Card>

      {settled ? null : (
        <>
          <SectionTitle>{lent ? 'Record a repayment' : 'Repay'}</SectionTitle>
          <Field
            label={`Amount (${settings.currency})`}
            value={amount}
            onChangeText={(t) => {
              setAmount(t);
              setMessage(null);
            }}
            placeholder="0"
            keyboardType="decimal-pad"
            error={message}
          />
          <Chips
            label={lent ? 'Received into' : 'Paid from'}
            options={accounts.map((a) => ({ value: a.id, label: `${a.name} · ${money(a.balanceMinor)}` }))}
            value={accountId}
            onChange={setAccountId}
          />
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            <View style={{ flex: 1 }}>
              <Button label={busy ? 'Saving…' : 'Save repayment'} onPress={() => void repay()} disabled={busy} />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                label="Fill full amount"
                variant="secondary"
                onPress={() => {
                  setAmount(money(debt.outstandingMinor).replace(/[^\d.]/g, ''));
                  setMessage(null);
                }}
              />
            </View>
          </View>
        </>
      )}

      {debt.repayments.length > 0 ? (
        <>
          <SectionTitle>Repayments</SectionTitle>
          <Card>
            {debt.repayments.map((r, i) => (
              <Row
                key={r.id}
                title={shortDate(r.occurredOn)}
                right={<Amount>{money(r.amountMinor)}</Amount>}
                last={i === debt.repayments.length - 1}
              />
            ))}
          </Card>
          <Muted>To correct a repayment, delete it from History in Wallet and record it again.</Muted>
        </>
      ) : null}

      <Note>
        Only the amount lent or borrowed is tracked here. Enter any interest or fee as a normal expense.
      </Note>
    </Screen>
  );
}
