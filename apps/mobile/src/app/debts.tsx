import { useRouter } from 'expo-router';
import { Text, View } from 'react-native';

import * as debtsRepo from '@/db/debts';
import { dueLabel, shortDate } from '@/format';
import { type Debt, useLedger } from '@/state/ledger';
import { colors, space } from '@/theme';
import {
  Amount,
  BackHeader,
  Button,
  Card,
  Muted,
  Note,
  ProgressBar,
  Screen,
  SectionTitle,
  styles as ui,
} from '@/ui';

export default function DebtsScreen() {
  const { debts, debtItems, owedToYouMinor, youOweMinor, today, money, mutate } = useLedger();
  const router = useRouter();

  const open = debts.filter((d) => d.outstandingMinor > 0);
  const lent = open.filter((d) => d.direction === 'lent');
  const borrowed = open.filter((d) => d.direction === 'borrowed');
  const settled = debts.filter((d) => d.outstandingMinor === 0);
  const itemsOut = debtItems.filter((i) => i.status === 'out');

  const debtCard = (d: Debt) => {
    const due = d.dueOn ? dueLabel(d.dueOn, today) : null;
    return (
      <Card key={d.id} style={{ padding: space.lg, gap: space.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' }}>
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={{ fontSize: 16, fontWeight: '700', color: colors.ink }}>{d.contactLabel}</Text>
            <Muted>
              {d.direction === 'lent' ? 'Lent' : 'Borrowed'} {money(d.principalMinor)} on{' '}
              {shortDate(d.startedOn)}
            </Muted>
            {due ? <Text style={[ui.muted, due.overdue && ui.warnText]}>{due.text}</Text> : null}
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Amount style={{ fontSize: 18 }}>{money(d.outstandingMinor)}</Amount>
            <Muted>still owed</Muted>
          </View>
        </View>
        {d.repaidMinor > 0 ? <ProgressBar ratio={d.repaidMinor / d.principalMinor} /> : null}
        <Button
          label={d.direction === 'lent' ? 'Record repayment' : 'Repay'}
          variant="secondary"
          small
          onPress={() => router.push({ pathname: '/debt', params: { id: d.id } })}
        />
      </Card>
    );
  };

  return (
    <Screen>
      <BackHeader title="Borrow and lend" right={<Button label="Add" small onPress={() => router.push('/debt-new')} />} />

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Card style={{ flex: 1, padding: space.lg, gap: 4 }}>
          <Muted>Owed to you</Muted>
          <Amount style={{ fontSize: 22 }}>{money(owedToYouMinor)}</Amount>
        </Card>
        <Card style={{ flex: 1, padding: space.lg, gap: 4 }}>
          <Muted>You owe</Muted>
          <Amount style={{ fontSize: 22 }}>{money(youOweMinor)}</Amount>
        </Card>
      </View>

      {debts.length === 0 && debtItems.length === 0 ? (
        <Card style={{ padding: space.lg, gap: space.sm }}>
          <SectionTitle>Nothing lent or borrowed</SectionTitle>
          <Muted>
            Keep track of money you lend or borrow, part-repayments, and things like a book or a charger
            that are out on loan.
          </Muted>
        </Card>
      ) : null}

      {lent.length > 0 ? (
        <View style={{ gap: space.sm }}>
          <SectionTitle>Owed to you</SectionTitle>
          {lent.map(debtCard)}
        </View>
      ) : null}

      {borrowed.length > 0 ? (
        <View style={{ gap: space.sm }}>
          <SectionTitle>You owe</SectionTitle>
          {borrowed.map(debtCard)}
        </View>
      ) : null}

      {itemsOut.length > 0 ? (
        <View style={{ gap: space.sm }}>
          <SectionTitle>Items</SectionTitle>
          {itemsOut.map((item) => (
            <Card key={item.id} style={{ padding: space.lg, gap: space.md }}>
              <View style={{ gap: 3 }}>
                <Text style={{ fontSize: 16, fontWeight: '700', color: colors.ink }}>{item.itemName}</Text>
                <Muted>
                  {item.direction === 'lent' ? 'Lent to' : 'Borrowed from'} {item.contactLabel} on{' '}
                  {shortDate(item.startedOn)}
                  {item.dueOn ? ` · back by ${shortDate(item.dueOn)}` : ''}
                </Muted>
              </View>
              <View style={{ flexDirection: 'row', gap: space.sm }}>
                <View style={{ flex: 1 }}>
                  <Button
                    label="Mark returned"
                    variant="secondary"
                    small
                    onPress={() => void mutate((db) => debtsRepo.setDebtItemReturned(db, item.id))}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Button
                    label="Remove"
                    variant="danger"
                    small
                    onPress={() => void mutate((db) => debtsRepo.deleteDebtItem(db, item.id))}
                  />
                </View>
              </View>
            </Card>
          ))}
        </View>
      ) : null}

      {settled.length > 0 ? (
        <View style={{ gap: space.sm }}>
          <SectionTitle>Settled</SectionTitle>
          <Card>
            {settled.map((d, i) => (
              <View
                key={d.id}
                style={[ui.row, i < settled.length - 1 && ui.rowBorder, { justifyContent: 'space-between' }]}>
                <View style={{ flex: 1 }}>
                  <Text style={ui.rowTitle}>{d.contactLabel}</Text>
                  <Muted>{d.direction === 'lent' ? 'Repaid to you in full' : 'You repaid in full'}</Muted>
                </View>
                <Amount style={{ color: colors.muted }}>{money(d.principalMinor)}</Amount>
              </View>
            ))}
          </Card>
        </View>
      ) : null}

      <Note>
        Lending and borrowing change your cash but are not counted as spending or income. Money owed to
        you is not counted as cash until it arrives. Reminders go only to you.
      </Note>
    </Screen>
  );
}
