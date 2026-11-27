import { monthOf } from '@lifepocket/financial-engine';
import { useRouter } from 'expo-router';
import { Alert, Platform, Pressable, Text, View } from 'react-native';

import * as repo from '@/db/repo';
import { monthLabel, relativeDate } from '@/format';
import { useLedger } from '@/state/ledger';
import { space } from '@/theme';
import {
  Amount,
  Button,
  Card,
  Muted,
  ProgressBar,
  Row,
  Screen,
  SectionTitle,
  Title,
  styles as ui,
} from '@/ui';

const TYPE_LABEL: Record<repo.AccountType, string> = {
  cash: 'Cash',
  bank: 'Bank',
  mobile_wallet: 'Mobile wallet',
};

const KIND_LABEL: Record<string, string> = {
  income: 'Income',
  expense: 'Expense',
  transfer: 'Transfer',
  opening: 'Opening balance',
  lend: 'Lent',
  borrow: 'Borrowed',
  repayment_in: 'Repayment received',
  repayment_out: 'Repayment made',
};

export default function WalletScreen() {
  const {
    accounts,
    transactions,
    categories,
    budgets,
    goals,
    reserveShortfallMinor,
    today,
    money,
    mutate,
  } = useLedger();
  const router = useRouter();
  const total = accounts.reduce((sum, a) => sum + a.balanceMinor, 0);
  const nameOf = (list: { id: string; name: string }[], id?: string | null) =>
    list.find((x) => x.id === id)?.name;

  function confirmDelete(tx: repo.LedgerTransaction) {
    const message = tx.obligationId
      ? 'This expense paid a bill. Deleting it will reopen that bill.'
      : 'This removes the entry and updates your balances.';
    const run = () => void mutate((db) => repo.deleteTransaction(db, tx.id));
    if (Platform.OS === 'web') {
      if (globalThis.confirm?.(`Delete this entry? ${message}`)) run();
      return;
    }
    Alert.alert('Delete this entry?', message, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: run },
    ]);
  }

  return (
    <Screen edges={['top']}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
        <View>
          <Title>Wallet</Title>
          <Muted>Total across accounts</Muted>
        </View>
        <Amount style={{ fontSize: 26 }}>{money(total)}</Amount>
      </View>

      <View style={{ gap: space.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <SectionTitle>Accounts</SectionTitle>
          <Button label="Add account" variant="ghost" small onPress={() => router.push('/account-new')} />
        </View>
        <Card>
          {accounts.map((a, i) => (
            <Row
              key={a.id}
              title={a.name}
              subtitle={TYPE_LABEL[a.type]}
              right={<Amount>{money(a.balanceMinor)}</Amount>}
              last={i === accounts.length - 1}
            />
          ))}
        </Card>
      </View>

      <View style={{ gap: space.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <SectionTitle>{monthLabel(monthOf(today)).split(' ')[0]} budgets</SectionTitle>
          <Button label="Add budget" variant="ghost" small onPress={() => router.push('/budget')} />
        </View>
        {budgets.length === 0 ? (
          <Card style={{ padding: space.lg }}>
            <Muted>Set a monthly limit for a category, such as Food, to see how much is left.</Muted>
          </Card>
        ) : (
          <Card style={{ padding: space.lg, gap: space.lg }}>
            {budgets.map((b) => (
              <Pressable
                key={b.id}
                accessibilityRole="button"
                accessibilityLabel={`${b.categoryName} budget, ${money(b.usedMinor)} of ${money(b.limitMinor)}`}
                onPress={() => router.push({ pathname: '/budget', params: { categoryId: b.categoryId } })}
                style={{ gap: 6 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={ui.rowTitle}>{b.categoryName}</Text>
                  <Text style={[ui.muted, b.overMinor > 0 && ui.warnText]}>
                    {b.overMinor > 0
                      ? `Over by ${money(b.overMinor)}`
                      : `${money(b.usedMinor)} of ${money(b.limitMinor)}`}
                  </Text>
                </View>
                <ProgressBar ratio={b.ratio} over={b.overMinor > 0} />
                {b.overMinor > 0 ? (
                  <Muted>
                    {money(b.usedMinor)} spent of {money(b.limitMinor)}
                  </Muted>
                ) : null}
              </Pressable>
            ))}
          </Card>
        )}
      </View>

      <View style={{ gap: space.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <SectionTitle>Savings goals</SectionTitle>
          <Button label="Add goal" variant="ghost" small onPress={() => router.push('/goal-new')} />
        </View>
        {goals.length === 0 ? (
          <Card style={{ padding: space.lg }}>
            <Muted>Create a goal and reserve money for it. Reserved money is held back from your daily amount.</Muted>
          </Card>
        ) : (
          <Card style={{ padding: space.lg, gap: space.lg }}>
            {goals.map((g) => (
              <Pressable
                key={g.id}
                accessibilityRole="button"
                accessibilityLabel={`${g.name}, ${money(g.reservedMinor)} reserved of ${money(g.targetMinor)}`}
                onPress={() => router.push({ pathname: '/goal', params: { id: g.id } })}
                style={{ gap: 6 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={ui.rowTitle}>{g.name}</Text>
                  <Muted>
                    {money(g.reservedMinor)} of {money(g.targetMinor)}
                  </Muted>
                </View>
                <ProgressBar ratio={g.reservedMinor / g.targetMinor} />
              </Pressable>
            ))}
          </Card>
        )}
        {reserveShortfallMinor > 0 ? (
          <Text style={[ui.muted, ui.warnText]}>
            Your reserves are {money(reserveShortfallMinor)} more than the cash you have.
          </Text>
        ) : null}
      </View>

      <View style={{ gap: space.sm }}>
        <SectionTitle>History</SectionTitle>
        {transactions.length === 0 ? (
          <Card style={{ padding: space.lg }}>
            <Muted>Nothing recorded yet. Tap + to add income, an expense or a transfer.</Muted>
          </Card>
        ) : (
          <Card>
            {transactions.map((t, i) => {
              const negative = t.kind === 'expense' || t.kind === 'lend' || t.kind === 'repayment_out';
              const from = nameOf(accounts, t.accountId) ?? 'Account';
              const detail =
                t.kind === 'transfer'
                  ? `${from} to ${nameOf(accounts, t.toAccountId) ?? 'account'}`
                  : [nameOf(categories, t.categoryId), from].filter(Boolean).join(' · ');
              return (
                <Row
                  key={t.id}
                  title={
                    t.debtId && t.note
                      ? `${KIND_LABEL[t.kind]}: ${t.note}`
                      : (t.note ?? KIND_LABEL[t.kind] ?? t.kind)
                  }
                  subtitle={`${detail} · ${relativeDate(t.occurredOn, today)}`}
                  right={
                    <Amount>
                      {t.kind === 'transfer' || t.kind === 'opening'
                        ? money(t.amountMinor)
                        : money(negative ? -t.amountMinor : t.amountMinor)}
                    </Amount>
                  }
                  onPress={
                    t.kind === 'opening'
                      ? undefined
                      : t.kind === 'lend' || t.kind === 'borrow'
                        ? // Removing the original loan is done from its own screen,
                          // so the record and its repayments go together.
                          () => router.push({ pathname: '/debt', params: { id: t.debtId ?? '' } })
                        : t.kind === 'expense' || t.kind === 'income' || t.kind === 'transfer'
                          ? () => router.push({ pathname: '/quick-add', params: { id: t.id } })
                          : () => confirmDelete(t)
                  }
                  last={i === transactions.length - 1}
                />
              );
            })}
          </Card>
        )}
        {transactions.length > 0 ? <Muted>Tap an entry to change or delete it.</Muted> : null}
      </View>
    </Screen>
  );
}
