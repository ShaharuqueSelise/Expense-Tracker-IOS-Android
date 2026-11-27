import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { dueLabel } from '@/format';
import { useLedger } from '@/state/ledger';
import { colors, space } from '@/theme';
import { Amount, Button, Card, Muted, Row, Screen, SectionTitle, Title } from '@/ui';

export default function LifeScreen() {
  const { obligations, debtItems, owedToYouMinor, youOweMinor, today, money } = useLedger();
  const router = useRouter();
  const itemsOut = debtItems.filter((i) => i.status === 'out').length;

  const open = obligations.filter((o) => o.status === 'open');
  const overdue = open.filter((o) => o.dueOn < today);
  const upcoming = open.filter((o) => o.dueOn >= today);
  const done = obligations.filter((o) => o.status !== 'open').slice(-5).reverse();

  const list = (items: typeof open) => (
    <Card>
      {items.map((o, i) => (
        <Row
          key={o.id}
          title={o.title}
          subtitle={[
            dueLabel(o.dueOn, today).text,
            o.recurrence === 'weekly' ? 'Weekly' : o.recurrence === 'monthly' ? 'Monthly' : null,
            o.essential ? null : 'Optional',
          ]
            .filter(Boolean)
            .join(' · ')}
          subtitleWarn={o.dueOn < today}
          right={<Amount>{money(o.expectedMinor)}</Amount>}
          onPress={() => router.push({ pathname: '/pay-bill', params: { id: o.id } })}
          last={i === items.length - 1}
        />
      ))}
    </Card>
  );

  return (
    <Screen edges={['top']}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Title>Life</Title>
        <Button label="Add bill" small onPress={() => router.push('/bill-new')} />
      </View>

      {open.length === 0 ? (
        <Card style={{ padding: space.lg, gap: space.sm }}>
          <SectionTitle>No bills waiting</SectionTitle>
          <Muted>
            Add rent, internet, subscriptions or anything else with a due date. Unpaid bills are held
            back from your daily amount so the money is there when they fall due.
          </Muted>
        </Card>
      ) : null}

      {overdue.length > 0 ? (
        <View style={{ gap: space.sm }}>
          <SectionTitle style={{ color: colors.warnInk }}>Overdue</SectionTitle>
          {list(overdue)}
        </View>
      ) : null}

      {upcoming.length > 0 ? (
        <View style={{ gap: space.sm }}>
          <SectionTitle>Coming up</SectionTitle>
          {list(upcoming)}
        </View>
      ) : null}

      <Pressable
        accessibilityRole="button"
        onPress={() => router.push('/debts')}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: space.md,
          padding: space.lg,
          borderRadius: 16,
          backgroundColor: colors.primaryTint,
        }}>
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={{ fontSize: 15, fontWeight: '700', color: colors.primaryDark }}>Borrow and lend</Text>
          <Text style={{ fontSize: 13, color: colors.tintInk }}>
            {owedToYouMinor === 0 && youOweMinor === 0 && itemsOut === 0
              ? 'Track money and items on loan'
              : [
                  owedToYouMinor > 0 ? `${money(owedToYouMinor)} owed to you` : null,
                  youOweMinor > 0 ? `${money(youOweMinor)} you owe` : null,
                  itemsOut > 0 ? `${itemsOut} ${itemsOut === 1 ? 'item' : 'items'} out` : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={colors.primaryDark} />
      </Pressable>

      {done.length > 0 ? (
        <View style={{ gap: space.sm }}>
          <SectionTitle>Recently settled</SectionTitle>
          <Card>
            {done.map((o, i) => (
              <Row
                key={o.id}
                title={o.title}
                subtitle={o.status === 'paid' ? 'Paid' : 'Skipped'}
                right={<Amount style={{ color: colors.muted }}>{money(o.expectedMinor)}</Amount>}
                last={i === done.length - 1}
              />
            ))}
          </Card>
        </View>
      ) : null}
    </Screen>
  );
}
