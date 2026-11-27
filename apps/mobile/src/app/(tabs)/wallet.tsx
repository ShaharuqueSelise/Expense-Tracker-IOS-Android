import { monthOf } from '@lifepocket/financial-engine';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, Pressable, Text, View } from 'react-native';

import * as repo from '@/db/repo';
import { monthLabel, relativeDate } from '@/format';
import { useLedger } from '@/state/ledger';
import { space } from '@/theme';
import {
  Amount,
  Button,
  Card,
  Chips,
  Field,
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

type Filter = 'all' | 'expense' | 'income' | 'transfer' | 'loans';

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'expense', label: 'Expenses' },
  { value: 'income', label: 'Income' },
  { value: 'transfer', label: 'Transfers' },
  { value: 'loans', label: 'Loans' },
];

const FILTER_KINDS: Record<Filter, repo.LedgerTransaction['kind'][]> = {
  all: ['income', 'expense', 'transfer', 'opening', 'lend', 'borrow', 'repayment_in', 'repayment_out'],
  expense: ['expense'],
  income: ['income'],
  transfer: ['transfer'],
  loans: ['lend', 'borrow', 'repayment_in', 'repayment_out'],
};

/** Entries shown at a time; "Show more" adds another page. */
const PAGE = 30;

export default function WalletScreen() {
  const {
    accounts,
    allAccounts,
    allCategories,
    transactions,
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

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [limit, setLimit] = useState(PAGE);

  /** Title and detail line of an entry. Archived accounts and categories still show their names. */
  function describe(t: repo.LedgerTransaction): { title: string; detail: string } {
    const from = nameOf(allAccounts, t.accountId) ?? 'Account';
    return {
      title:
        t.debtId && t.note ? `${KIND_LABEL[t.kind]}: ${t.note}` : (t.note ?? KIND_LABEL[t.kind] ?? t.kind),
      detail:
        t.kind === 'transfer'
          ? `${from} to ${nameOf(allAccounts, t.toAccountId) ?? 'account'}`
          : [nameOf(allCategories, t.categoryId), from].filter(Boolean).join(' · '),
    };
  }

  const needle = query.trim().toLowerCase();
  const matching = transactions.filter((t) => {
    if (!FILTER_KINDS[filter].includes(t.kind)) return false;
    if (!needle) return true;
    const { title, detail } = describe(t);
    // Amounts match with or without separators: "1500" finds ৳1,500.
    const amount = money(t.amountMinor).replace(/[^\d.]/g, '');
    return `${title} ${detail} ${amount}`.toLowerCase().includes(needle.replace(/,/g, ''));
  });
  const shown = matching.slice(0, limit);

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
              subtitle={a.eligible ? TYPE_LABEL[a.type] : `${TYPE_LABEL[a.type]} · Not in Safe to Spend`}
              right={<Amount>{money(a.balanceMinor)}</Amount>}
              onPress={() => router.push({ pathname: '/account', params: { id: a.id } })}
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
          {goals.length > 0 ? (
            <Button label="See all" variant="ghost" small onPress={() => router.push('/goals')} />
          ) : (
            <Button label="Add goal" variant="ghost" small onPress={() => router.push('/goal-new')} />
          )}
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
        {transactions.length > 0 ? (
          <>
            <Field
              label="Search"
              value={query}
              onChangeText={(text) => {
                setQuery(text);
                setLimit(PAGE);
              }}
              placeholder="Note, category, account or amount"
              autoCapitalize="none"
              autoCorrect={false}
            />
            <Chips
              options={FILTERS}
              value={filter}
              onChange={(value) => {
                setFilter(value);
                setLimit(PAGE);
              }}
            />
          </>
        ) : null}
        {transactions.length === 0 ? (
          <Card style={{ padding: space.lg }}>
            <Muted>Nothing recorded yet. Tap + to add income, an expense or a transfer.</Muted>
          </Card>
        ) : shown.length === 0 ? (
          <Card style={{ padding: space.lg }}>
            <Muted>No entries match. Try a different word or filter.</Muted>
          </Card>
        ) : (
          <Card>
            {shown.map((t, i) => {
              const negative = t.kind === 'expense' || t.kind === 'lend' || t.kind === 'repayment_out';
              const { title, detail } = describe(t);
              return (
                <Row
                  key={t.id}
                  title={title}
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
                  last={i === shown.length - 1}
                />
              );
            })}
          </Card>
        )}
        {matching.length > shown.length ? (
          <Button
            label={`Show more (${matching.length - shown.length} older)`}
            variant="secondary"
            small
            onPress={() => setLimit((n) => n + PAGE)}
          />
        ) : null}
        {shown.length > 0 ? <Muted>Tap an entry to change or delete it.</Muted> : null}
      </View>
    </Screen>
  );
}
