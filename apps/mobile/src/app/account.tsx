import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, Text } from 'react-native';

import * as manage from '@/db/manage';
import type { AccountType } from '@/db/repo';
import { useLedger } from '@/state/ledger';
import { space } from '@/theme';
import { Amount, BackHeader, Button, Card, Chips, Field, Muted, Note, Screen, styles as ui, useGoBack } from '@/ui';

const TYPES: { value: AccountType; label: string }[] = [
  { value: 'cash', label: 'Cash' },
  { value: 'bank', label: 'Bank' },
  { value: 'mobile_wallet', label: 'Mobile wallet' },
];

export default function AccountScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { accounts, mutate, money } = useLedger();
  const goBack = useGoBack();
  const account = accounts.find((a) => a.id === id);

  const [name, setName] = useState(account?.name ?? '');
  const [type, setType] = useState<AccountType>(account?.type ?? 'cash');
  const [counted, setCounted] = useState<'yes' | 'no'>(account?.eligible === false ? 'no' : 'yes');
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  if (!account) {
    return (
      <Screen>
        <BackHeader title="Account" />
        <Card style={{ padding: space.lg }}>
          <Muted>This account no longer exists.</Muted>
        </Card>
      </Screen>
    );
  }

  const nameError = name.trim() ? null : 'Give the account a name';
  const isLast = accounts.length === 1;

  async function run(work: Parameters<typeof mutate>[0]) {
    if (saving) return;
    setSaving(true);
    setMessage(null);
    try {
      await mutate(work);
      goBack();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Could not save. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  function save() {
    setSubmitted(true);
    if (nameError) return;
    void run((db) => manage.updateAccount(db, account!.id, { name, type, eligible: counted === 'yes' }));
  }

  function archive() {
    if (isLast) {
      setMessage('This is your only account. Add another one before archiving it.');
      return;
    }
    if (account!.balanceMinor !== 0) {
      setMessage(
        `This account still holds ${money(account!.balanceMinor)}. Transfer it to another account first, so the money stays in your totals.`,
      );
      return;
    }
    const text = 'It disappears from your lists and pickers. Its past entries stay in History.';
    const go = () => void run((db) => manage.archiveAccount(db, account!.id));
    if (Platform.OS === 'web') {
      if (globalThis.confirm?.(`Archive this account? ${text}`)) go();
      return;
    }
    Alert.alert('Archive this account?', text, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Archive', style: 'destructive', onPress: go },
    ]);
  }

  return (
    <Screen
      footer={
        <>
          {message ? <Text style={ui.error}>{message}</Text> : null}
          <Button label={saving ? 'Saving…' : 'Save changes'} onPress={save} disabled={saving} />
          <Button label="Archive account" variant="danger" small onPress={archive} disabled={saving} />
        </>
      }>
      <BackHeader title="Account" />
      <Card style={{ padding: space.lg, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <Muted>Balance</Muted>
        <Amount style={{ fontSize: 22 }}>{money(account.balanceMinor)}</Amount>
      </Card>
      <Field label="Name" value={name} onChangeText={setName} maxLength={60} error={submitted ? nameError : null} />
      <Chips label="Type" options={TYPES} value={type} onChange={setType} />
      <Chips
        label="Count in Safe to Spend"
        options={[
          { value: 'yes', label: 'Yes' },
          { value: 'no', label: 'No, keep it separate' },
        ]}
        value={counted}
        onChange={setCounted}
      />
      <Note>
        {counted === 'yes'
          ? 'Money in this account counts as cash you can spend day to day.'
          : 'Money here is left out of your daily amount. Use this for savings you do not want to dip into, or money that is not really yours to spend.'}
      </Note>
    </Screen>
  );
}
