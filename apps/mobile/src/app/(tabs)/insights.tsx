import { Ionicons } from '@expo/vector-icons';
import { addMonths, monthOf, reportTotals } from '@lifepocket/financial-engine';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, Pressable, Text, View } from 'react-native';

import { deliverCsv } from '@/export-file';
import { buildCsv } from '@/export-rows';
import { monthLabel } from '@/format';
import { useLedger } from '@/state/ledger';
import { colors, radius, space, themedStyles } from '@/theme';
import { Amount, Button, Card, Muted, Screen, SectionTitle, Title } from '@/ui';

function monthRange(month: string): [string, string] {
  const first = `${month}-01`;
  const nextFirst = addMonths(first, 1);
  const last = new Date(Date.parse(`${nextFirst}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  return [first, last];
}

export default function InsightsScreen() {
  const { transactions, allCategories, allAccounts, settings, today, money } = useLedger();
  const router = useRouter();
  const [month, setMonth] = useState(monthOf(today));
  const [exporting, setExporting] = useState(false);
  const [exportNote, setExportNote] = useState<string | null>(null);

  const shift = (by: number) => setMonth(monthOf(addMonths(`${month}-01`, by)));
  const totals = reportTotals(transactions, ...monthRange(month));
  const previous = reportTotals(transactions, ...monthRange(monthOf(addMonths(`${month}-01`, -1))));
  const diff = totals.expenseMinor - previous.expenseMinor;

  async function runExport() {
    setExporting(true);
    setExportNote(null);
    try {
      const [from, to] = monthRange(month);
      const { csv, count } = buildCsv({
        transactions,
        accounts: allAccounts,
        categories: allCategories,
        currency: settings.currency,
        from,
        to,
      });
      if (count === 0) {
        setExportNote(`There is nothing recorded in ${monthLabel(month)} to export.`);
        return;
      }
      await deliverCsv(`lifepocket-${month}.csv`, csv);
      setExportNote(`${count} ${count === 1 ? 'record' : 'records'} exported.`);
    } catch (e) {
      setExportNote(e instanceof Error ? e.message : 'Could not export. Please try again.');
    } finally {
      setExporting(false);
    }
  }

  /** The file holds amounts, notes and names in plain text, so say so first. */
  function confirmExport() {
    const message =
      'The file lists your amounts, notes and names in plain text. Anyone you send it to, or any app you save it in, can read it.';
    if (Platform.OS === 'web') {
      if (globalThis.confirm?.(`Export your records? ${message}`)) void runExport();
      return;
    }
    Alert.alert('Export your records?', message, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Export', onPress: () => void runExport() },
    ]);
  }

  const rows = [...totals.expenseByCategory.entries()]
    .map(([id, amount]) => ({
      id,
      amount,
      name: allCategories.find((c) => c.id === id)?.name ?? 'Uncategorised',
    }))
    .sort((a, b) => b.amount - a.amount);
  const max = rows[0]?.amount ?? 0;

  return (
    <Screen edges={['top']}>
      <Title>Insights</Title>

      <View style={local.monthBar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Previous month"
          onPress={() => shift(-1)}
          style={local.monthButton}>
          <Ionicons name="chevron-back" size={20} color={colors.ink} />
        </Pressable>
        <Text style={local.monthText}>{monthLabel(month)}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Next month"
          disabled={month >= monthOf(today)}
          onPress={() => shift(1)}
          style={[local.monthButton, month >= monthOf(today) && { opacity: 0.35 }]}>
          <Ionicons name="chevron-forward" size={20} color={colors.ink} />
        </Pressable>
      </View>

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Card style={local.tile}>
          <Muted>Income</Muted>
          <Amount style={local.tileAmount}>{money(totals.incomeMinor)}</Amount>
        </Card>
        <Card style={local.tile}>
          <Muted>Spent</Muted>
          <Amount style={local.tileAmount}>{money(totals.expenseMinor)}</Amount>
          {previous.expenseMinor > 0 && diff !== 0 ? (
            <Muted>
              {money(Math.abs(diff))} {diff < 0 ? 'less' : 'more'} than the month before
            </Muted>
          ) : null}
        </Card>
      </View>

      <Card style={{ padding: space.lg, gap: space.md }}>
        <SectionTitle>Where it went</SectionTitle>
        {rows.length === 0 ? (
          <Muted>No spending recorded in {monthLabel(month)}.</Muted>
        ) : (
          rows.map((r) => (
            <View key={r.id} style={{ gap: 6 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ fontSize: 14, color: colors.ink }}>{r.name}</Text>
                <Amount style={{ fontSize: 14 }}>{money(r.amount)}</Amount>
              </View>
              <View style={local.barTrack}>
                <View style={[local.bar, { width: `${max > 0 ? (r.amount / max) * 100 : 0}%` }]} />
              </View>
            </View>
          ))
        )}
        <Muted>Transfers, lending, borrowing and opening balances are left out of these totals.</Muted>
      </Card>

      <Pressable
        accessibilityRole="button"
        onPress={() => router.push('/simulator')}
        style={local.simulator}>
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={{ color: colors.white, fontSize: 16, fontWeight: '700' }}>Can I afford it?</Text>
          <Text style={{ color: colors.onPrimarySoft, fontSize: 13 }}>
            Try a purchase before you make it
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={colors.white} />
      </Pressable>

      <Button
        label={exporting ? 'Preparing…' : `Export ${monthLabel(month)} as CSV`}
        variant="secondary"
        disabled={exporting}
        onPress={confirmExport}
      />
      {exportNote ? <Muted style={{ textAlign: 'center' }}>{exportNote}</Muted> : null}
    </Screen>
  );
}

const local = themedStyles(() => ({
  monthBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  monthButton: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.inputLine,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthText: { fontSize: 16, fontWeight: '700', color: colors.ink },
  tile: { flex: 1, padding: space.lg, gap: 4 },
  tileAmount: { fontSize: 22 },
  barTrack: { height: 10, borderRadius: 5, backgroundColor: colors.line, overflow: 'hidden' },
  bar: { height: 10, borderRadius: 5, backgroundColor: colors.link },
  simulator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.primaryDark,
  },
}));
