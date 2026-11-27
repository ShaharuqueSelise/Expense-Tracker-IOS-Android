import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { dueLabel, longDate, relativeDate, shortDate } from '@/format';
import { type Ledger, useLedger } from '@/state/ledger';
import { colors, radius, space } from '@/theme';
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

export default function TodayScreen() {
  const ledger = useLedger();
  const router = useRouter();
  const { today, obligations, transactions, allCategories, allAccounts, goals, money } = ledger;

  const attention = obligations
    .filter((o) => o.status === 'open')
    .filter((o) => o.dueOn <= (ledger.horizon ?? o.dueOn))
    .slice(0, 3);
  const recent = transactions.filter((t) => t.kind !== 'opening').slice(0, 4);
  const nameOf = (list: { id: string; name: string }[], id?: string | null) =>
    list.find((x) => x.id === id)?.name;

  return (
    <Screen edges={['top']}>
      <View style={local.header}>
        <View>
          <Muted>{longDate(today)}</Muted>
          <Title>Today</Title>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Settings"
          onPress={() => router.push('/settings')}
          style={local.iconButton}>
          <Ionicons name="settings-outline" size={22} color={colors.ink} />
        </Pressable>
      </View>

      <AllowanceCard ledger={ledger} />

      <View style={{ gap: space.sm }}>
        <View style={local.sectionHeader}>
          <SectionTitle>Needs attention</SectionTitle>
          <Button label="Add bill" variant="ghost" small onPress={() => router.push('/bill-new')} />
        </View>
        {attention.length === 0 ? (
          <Card style={local.empty}>
            <Muted>Nothing due before your next payday. Add a bill to keep it on your radar.</Muted>
          </Card>
        ) : (
          <Card>
            {attention.map((o, i) => {
              const due = dueLabel(o.dueOn, today);
              return (
                <Row
                  key={o.id}
                  title={o.title}
                  subtitle={due.text}
                  subtitleWarn={due.overdue}
                  right={<Amount>{money(o.expectedMinor)}</Amount>}
                  onPress={() => router.push({ pathname: '/pay-bill', params: { id: o.id } })}
                  last={i === attention.length - 1}
                />
              );
            })}
          </Card>
        )}
      </View>

      {goals[0] ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${goals[0].name}, ${money(goals[0].reservedMinor)} reserved of ${money(goals[0].targetMinor)}`}
          onPress={() => router.push({ pathname: '/goal', params: { id: goals[0]!.id } })}>
          <Card style={{ padding: space.lg, gap: 10 }}>
            <View style={local.sectionHeader}>
              <Text style={ui.rowTitle}>{goals[0].name}</Text>
              <Muted>
                {money(goals[0].reservedMinor)} of {money(goals[0].targetMinor)}
              </Muted>
            </View>
            <ProgressBar ratio={goals[0].reservedMinor / goals[0].targetMinor} />
          </Card>
        </Pressable>
      ) : null}

      <View style={{ gap: space.sm }}>
        <SectionTitle>Recent</SectionTitle>
        {recent.length === 0 ? (
          <Card style={local.empty}>
            <Muted>No spending recorded yet. Tap + to add your first expense.</Muted>
          </Card>
        ) : (
          <Card>
            {recent.map((t, i) => {
              const sign = t.kind === 'expense' || t.kind === 'lend' || t.kind === 'repayment_out' ? -1 : 1;
              const title =
                t.note ??
                (t.kind === 'transfer'
                  ? `To ${nameOf(allAccounts, t.toAccountId) ?? 'account'}`
                  : (nameOf(allCategories, t.categoryId) ?? t.kind));
              const detail = [
                t.kind === 'transfer' ? 'Transfer' : nameOf(allCategories, t.categoryId),
                nameOf(allAccounts, t.accountId),
                relativeDate(t.occurredOn, today),
              ]
                .filter(Boolean)
                .join(' · ');
              return (
                <Row
                  key={t.id}
                  title={title}
                  subtitle={detail}
                  right={
                    <Amount>{t.kind === 'transfer' ? money(t.amountMinor) : money(sign * t.amountMinor)}</Amount>
                  }
                  last={i === recent.length - 1}
                />
              );
            })}
          </Card>
        )}
      </View>
    </Screen>
  );
}

function AllowanceCard({ ledger }: { ledger: Ledger & { money: (n: number) => string } }) {
  const router = useRouter();
  const { allowance, settings, horizon, money } = ledger;

  if (allowance.status === 'incomplete') {
    const missing = allowance.reasons.map((r) =>
      r === 'no_horizon'
        ? 'your next payday'
        : r === 'horizon_passed'
          ? 'a new payday (the last one has passed)'
          : 'how much you still need for essentials',
    );
    return (
      <View style={local.hero}>
        <Text style={local.heroLabel}>Safe to spend today</Text>
        <Text style={local.heroIncomplete}>Not ready yet</Text>
        <Text style={local.heroSub}>To work this out, LifePocket needs {missing.join(' and ')}.</Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/settings')}
          style={local.heroLink}>
          <Text style={local.heroLinkText}>Finish setup</Text>
          <Ionicons name="chevron-forward" size={20} color={colors.white} />
        </Pressable>
      </View>
    );
  }

  const { days } = allowance.breakdown;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Safe to spend today ${money(allowance.perDayMinor)}. See how this is worked out.`}
      onPress={() => router.push('/breakdown')}
      style={local.hero}>
      <Text style={local.heroLabel}>Safe to spend today</Text>
      <Text style={local.heroAmount}>{money(allowance.perDayMinor)}</Text>
      <Text style={local.heroSub}>
        {days === 1 ? 'For today' : `Each day for ${days} days`}
        {settings.payday ? `, until payday on ${shortDate(settings.payday)}` : ''}
      </Text>
      {allowance.shortfallMinor > 0 ? (
        <View style={local.shortfall}>
          <Text style={local.shortfallText}>
            You are {money(allowance.shortfallMinor)} short of covering bills, essentials and savings
            {horizon ? ` through ${shortDate(horizon)}` : ''}.
          </Text>
        </View>
      ) : null}
      <View style={local.heroLink}>
        <Text style={local.heroLinkText}>See how this is worked out</Text>
        <Ionicons name="chevron-forward" size={20} color={colors.white} />
      </View>
    </Pressable>
  );
}

const local = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  empty: { padding: space.lg },
  hero: { backgroundColor: colors.primaryDark, borderRadius: radius.xl, padding: space.xl, gap: 6 },
  heroLabel: { color: colors.onPrimaryMuted, fontSize: 13, fontWeight: '600' },
  heroAmount: { color: colors.white, fontSize: 52, fontWeight: '700', fontVariant: ['tabular-nums'] },
  heroIncomplete: { color: colors.white, fontSize: 30, fontWeight: '700' },
  heroSub: { color: colors.onPrimarySoft, fontSize: 14, lineHeight: 20 },
  heroLink: {
    marginTop: 10,
    paddingTop: space.md,
    borderTopWidth: 1,
    borderTopColor: colors.primaryLine,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroLinkText: { color: colors.white, fontSize: 14, fontWeight: '600' },
  shortfall: { marginTop: 6, backgroundColor: colors.white, borderRadius: radius.sm, padding: space.md },
  shortfallText: { ...ui.muted, color: colors.warnInk, fontWeight: '600' },
});
