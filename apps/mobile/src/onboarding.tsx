import { Ionicons } from '@expo/vector-icons';
import { addDays, parseToMinor, todayIn } from '@lifepocket/financial-engine';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import * as repo from '@/db/repo';
import { DateField } from '@/date-field';
import { dateError } from '@/format';
import { useLedgerContext } from '@/state/ledger';
import { colors, radius, space } from '@/theme';
import { Body, Button, Card, Chips, Field, Muted, Screen, Title } from '@/ui';

const CURRENCIES = [
  { value: 'BDT', label: 'BDT (৳)' },
  { value: 'USD', label: 'USD ($)' },
  { value: 'EUR', label: 'EUR (€)' },
  { value: 'INR', label: 'INR (₹)' },
];

const ACCOUNT_TYPES: { value: repo.AccountType; label: string }[] = [
  { value: 'cash', label: 'Cash' },
  { value: 'bank', label: 'Bank' },
  { value: 'mobile_wallet', label: 'Mobile wallet' },
];

function deviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Dhaka';
  } catch {
    return 'Asia/Dhaka';
  }
}

export function Onboarding() {
  const [step, setStep] = useState<'welcome' | 'setup'>('welcome');
  return step === 'welcome' ? (
    <Welcome onStart={() => setStep('setup')} />
  ) : (
    <Setup onBack={() => setStep('welcome')} />
  );
}

function Welcome({ onStart }: { onStart: () => void }) {
  const points = [
    'No account or bank connection needed',
    'Works offline, stored on your phone',
    'Cloud backup is optional, and can be added later',
  ];
  return (
    <SafeAreaView style={welcome.screen}>
      <StatusBar style="light" />
      <View style={welcome.brand}>
        <View style={welcome.mark}>
          <Ionicons name="wallet-outline" size={22} color={colors.primaryDark} />
        </View>
        <Text style={welcome.brandName}>LifePocket</Text>
      </View>
      <View style={welcome.middle}>
        <Text accessibilityRole="header" style={welcome.headline}>
          Know what you can afford today.
        </Text>
        <Text style={welcome.lead}>
          See what you spent, what is due next, and how much is safe to spend, in one private app.
        </Text>
        <View style={{ gap: 14, marginTop: space.sm }}>
          {points.map((p) => (
            <View key={p} style={welcome.point}>
              <Ionicons name="checkmark" size={20} color={colors.onPrimaryMuted} />
              <Text style={welcome.pointText}>{p}</Text>
            </View>
          ))}
        </View>
      </View>
      <View style={{ gap: space.md }}>
        <Pressable accessibilityRole="button" onPress={onStart} style={welcome.cta}>
          <Text style={welcome.ctaLabel}>Start without an account</Text>
        </Pressable>
        <Text style={welcome.small}>
          Estimates are a guide based on what you enter. They are not a guarantee.
        </Text>
      </View>
    </SafeAreaView>
  );
}

function Setup({ onBack }: { onBack: () => void }) {
  const { mutate } = useLedgerContext();
  const timezone = deviceTimeZone();
  const today = todayIn(timezone);

  const [currency, setCurrency] = useState('BDT');
  const [accountName, setAccountName] = useState('Cash');
  const [accountType, setAccountType] = useState<repo.AccountType>('cash');
  const [opening, setOpening] = useState('');
  const [payday, setPayday] = useState('');
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const openingMinor = opening.trim() === '' ? 0 : parseToMinor(opening, currency);
  const errors = {
    accountName: accountName.trim() ? null : 'Give the account a name',
    opening: openingMinor === null ? 'Enter a valid amount' : null,
    payday:
      payday.trim() === ''
        ? null
        : (dateError(payday.trim()) ?? (payday.trim() <= today ? 'Pick a date after today' : null)),
  };
  const valid = !errors.accountName && !errors.opening && !errors.payday;

  async function save() {
    setSubmitted(true);
    if (!valid || saving) return;
    setSaving(true);
    try {
      await mutate((db) =>
        repo.completeSetup(db, {
          currency,
          timezone,
          accountName,
          accountType,
          openingMinor: openingMinor ?? 0,
          payday: payday.trim() || null,
          today,
        }),
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen
      footer={
        <>
          <Button label={saving ? 'Saving…' : 'Continue'} onPress={save} disabled={saving} />
          <Button label="Back" variant="ghost" onPress={onBack} />
        </>
      }>
      <Title>Set up your money</Title>
      <Body style={{ color: colors.muted }}>You can change most of this later in Settings.</Body>

      <Chips label="Currency" options={CURRENCIES} value={currency} onChange={setCurrency} />
      <Muted>Currency cannot be changed once you have added records. Time zone: {timezone}.</Muted>

      <Card style={{ padding: space.lg, gap: 14 }}>
        <Text style={{ fontSize: 13, fontWeight: '700', color: colors.ink }}>Your first account</Text>
        <Field
          label="Name"
          value={accountName}
          onChangeText={setAccountName}
          error={submitted ? errors.accountName : null}
        />
        <Chips label="Type" options={ACCOUNT_TYPES} value={accountType} onChange={setAccountType} />
        <Field
          label="Opening balance"
          value={opening}
          onChangeText={setOpening}
          placeholder="0"
          keyboardType="decimal-pad"
          error={submitted ? errors.opening : null}
        />
      </Card>

      <DateField
        label="Next payday or funding date (optional)"
        value={payday}
        onChange={setPayday}
        today={today}
        min={addDays(today, 1)}
        optional
        hint="Used to work out how many days your money needs to last."
        error={submitted ? errors.payday : null}
      />
    </Screen>
  );
}

const welcome = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.primaryDark, paddingHorizontal: space.xxl, paddingVertical: space.xxl },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  mark: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandName: { color: colors.white, fontSize: 20, fontWeight: '700' },
  middle: { flex: 1, justifyContent: 'center', gap: space.xl },
  headline: { color: colors.white, fontSize: 38, lineHeight: 42, fontWeight: '700' },
  lead: { color: colors.onPrimarySoft, fontSize: 17, lineHeight: 25 },
  point: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  pointText: { color: colors.white, fontSize: 15, flex: 1 },
  cta: { minHeight: 54, borderRadius: radius.lg, backgroundColor: colors.white, justifyContent: 'center' },
  ctaLabel: {
    color: colors.primaryDark,
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
    paddingVertical: space.lg,
  },
  small: { color: colors.onPrimaryMuted, fontSize: 13, lineHeight: 19, textAlign: 'center' },
});
