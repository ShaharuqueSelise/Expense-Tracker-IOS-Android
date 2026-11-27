import { Ionicons } from '@expo/vector-icons';
import { type Href, useRouter } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { dueLabel, longDate, relativeDate, shortDate } from '@/format';
import { Appear, CountUp } from '@/motion';
import { DaysBar, FloatingSymbols, Ring } from '@/spend-ring';
import { type Ledger, useLedger } from '@/state/ledger';
import { colors, radius, space, themedStyles } from '@/theme';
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

const SHORTCUTS: { label: string; icon: keyof typeof Ionicons.glyphMap; href: Href }[] = [
  { label: 'Goals', icon: 'flag-outline', href: '/goals' },
  { label: 'Bills', icon: 'receipt-outline', href: '/life' },
  { label: 'Budgets', icon: 'pie-chart-outline', href: '/budget' },
  { label: 'Borrow & lend', icon: 'swap-horizontal-outline', href: '/debts' },
  { label: 'Can I afford it?', icon: 'calculator-outline', href: '/simulator' },
  { label: 'Categories', icon: 'pricetags-outline', href: '/categories' },
];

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

      <Appear>
        <AllowanceCard ledger={ledger} />
      </Appear>

      {/* One tap to every part of the app, so nothing is buried in a tab. */}
      <Appear delay={60} style={local.shortcuts}>
        {SHORTCUTS.map((s) => (
          <Pressable
            key={s.label}
            accessibilityRole="button"
            accessibilityLabel={s.label}
            onPress={() => router.push(s.href)}
            style={({ pressed }) => [local.shortcut, pressed && { opacity: 0.6 }]}>
            <View style={local.shortcutIcon}>
              <Ionicons name={s.icon} size={20} color={colors.link} />
            </View>
            <Text style={local.shortcutLabel} numberOfLines={1}>
              {s.label}
            </Text>
          </Pressable>
        ))}
      </Appear>

      <View style={{ gap: space.sm }}>
        <View style={local.sectionHeader}>
          <SectionTitle>Needs attention</SectionTitle>
          <Button label="Add bill" variant="ghost" small onPress={() => router.push('/bill-new')} />
        </View>
        {attention.length === 0 ? (
          <Card delay={80} style={local.empty}>
            <Muted>Nothing due before your next payday. Add a bill to keep it on your radar.</Muted>
          </Card>
        ) : (
          <Card delay={80}>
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
          <Card delay={140} style={{ padding: space.lg, gap: 10 }}>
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
          <Card delay={200} style={local.empty}>
            <Muted>No spending recorded yet. Tap + to add your first expense.</Muted>
          </Card>
        ) : (
          <Card delay={200}>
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

  const { days, poolMinor, availableMinor } = allowance.breakdown;
  const freeMinor = Math.max(0, poolMinor);
  const freeShare = availableMinor > 0 ? freeMinor / availableMinor : 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Safe to spend today ${money(allowance.perDayMinor)}. See how this is worked out.`}
      onPress={() => router.push('/breakdown')}
      style={[local.hero, local.heroRich]}>
      <FloatingSymbols />
      <Text style={local.heroLabel}>Safe to spend today</Text>

      {/* The ring shows how much of your cash is free to spend once bills,
          essentials, savings and the buffer are set aside. */}
      <View style={local.ringWrap}>
        <Ring ratio={freeShare}>
          <CountUp value={allowance.perDayMinor} format={money} style={local.ringAmount} />
          <Text style={local.ringCaption}>per day</Text>
        </Ring>
        <View style={[local.pill, allowance.shortfallMinor > 0 && local.pillWarn]}>
          <Text style={[local.pillText, allowance.shortfallMinor > 0 && local.pillTextWarn]}>
            {allowance.shortfallMinor > 0
              ? `${money(allowance.shortfallMinor)} short`
              : `${money(freeMinor)} free to spend`}
          </Text>
        </View>
      </View>

      <View style={local.paydayRow}>
        <View>
          <Text style={local.eyebrow}>NEXT PAYDAY</Text>
          <Text style={local.paydayDate}>{settings.payday ? shortDate(settings.payday) : 'Not set'}</Text>
        </View>
        <Text style={local.paydayIn}>{days === 1 ? 'tomorrow' : `in ${days} days`}</Text>
      </View>
      <DaysBar days={days} />
      <View style={local.barLabels}>
        <Text style={local.barLabel}>Today</Text>
        <Text style={local.barLabel}>Payday</Text>
      </View>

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

const local = themedStyles(() => ({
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
  shortcuts: { flexDirection: 'row', flexWrap: 'wrap', rowGap: space.md },
  // Three to a row; each is at least 44pt tall to stay easy to tap.
  shortcut: { width: '33.33%', alignItems: 'center', gap: 6, paddingVertical: 4 },
  shortcutIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shortcutLabel: { fontSize: 12, fontWeight: '600', color: colors.ink },
  empty: { padding: space.lg },
  hero: { backgroundColor: colors.primaryDark, borderRadius: radius.xl, padding: space.xl, gap: 6 },
  heroLabel: { color: colors.onPrimaryMuted, fontSize: 13, fontWeight: '600' },
  // The animated version of the card: the drifting symbols sit behind, so they are clipped to its corners.
  heroRich: { overflow: 'hidden', gap: space.md },
  ringWrap: { alignItems: 'center', paddingTop: space.sm },
  ringAmount: { color: colors.white, fontSize: 36, fontWeight: '700', fontVariant: ['tabular-nums'] },
  ringCaption: { color: colors.onPrimaryMuted, fontSize: 14 },
  pill: {
    // Sits clear of the ring so the whole circle, and the knob at its tip, stay visible.
    marginTop: 12,
    paddingHorizontal: space.lg,
    paddingVertical: 7,
    borderRadius: 18,
    backgroundColor: '#7FE3C4',
    borderWidth: 3,
    borderColor: colors.primaryDark,
  },
  pillWarn: { backgroundColor: '#FFD9A8' },
  pillText: { color: '#06382E', fontSize: 14, fontWeight: '700', fontVariant: ['tabular-nums'] },
  pillTextWarn: { color: '#5C2A00' },
  paydayRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingTop: space.md,
    borderTopWidth: 1,
    borderTopColor: colors.primaryLine,
  },
  eyebrow: { color: colors.onPrimaryMuted, fontSize: 11, fontWeight: '700', letterSpacing: 0.8 },
  paydayDate: { color: colors.white, fontSize: 22, fontWeight: '700' },
  paydayIn: { color: '#7FE3C4', fontSize: 15, fontWeight: '600' },
  barLabels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: -4 },
  barLabel: { color: colors.onPrimaryMuted, fontSize: 12 },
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
  shortfall: { marginTop: 6, backgroundColor: colors.surface, borderRadius: radius.sm, padding: space.md },
  shortfallText: { ...ui.muted, color: colors.warnInk, fontWeight: '600' },
}));
