import { addDays, parseToMinor } from '@lifepocket/financial-engine';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, Text, View } from 'react-native';

import { appLockSupported, canUseAppLock, confirmIdentity } from '@/app-lock';
import { encryptionState } from '@/db/encryption';
import * as repo from '@/db/repo';
import { DateField } from '@/date-field';
import { dateError } from '@/format';
import { ensureReminderPermission, remindersSupported } from '@/reminders';
import { useLedger } from '@/state/ledger';
import { colors, radius, space } from '@/theme';
import { BackHeader, Button, Card, Chips, Field, Muted, Row, Screen, SectionTitle, useGoBack } from '@/ui';

/** Minor units back to a plain editable string, e.g. 300000 -> "3000". */
function toInput(minor: number | null, format: (n: number) => string): string {
  return minor === null ? '' : format(minor).replace(/[^\d.]/g, '');
}

export default function SettingsScreen() {
  const { settings, today, mutate, money } = useLedger();
  const goBack = useGoBack();
  const router = useRouter();
  const [reminderMessage, setReminderMessage] = useState<string | null>(null);
  const [lockMessage, setLockMessage] = useState<string | null>(null);
  const encrypted = encryptionState() === 'encrypted';

  async function setAppLock(on: boolean) {
    setLockMessage(null);
    try {
      if (on && !(await canUseAppLock())) {
        setLockMessage('Set a screen lock (PIN, fingerprint or face) in your phone settings first.');
        return;
      }
      // Turning the lock on or off both need the person holding the phone to prove it is theirs.
      const ok = await confirmIdentity(on ? 'Confirm to turn on app lock' : 'Confirm to turn off app lock');
      if (!ok) {
        setLockMessage('Not confirmed, so nothing was changed.');
        return;
      }
      await mutate((db) => repo.updateSettings(db, { appLock: on }));
    } catch {
      setLockMessage('Could not check your identity on this phone.');
    }
  }

  async function setReminders(on: boolean) {
    setReminderMessage(null);
    // Ask for permission only at the moment the user turns reminders on.
    if (on && !(await ensureReminderPermission())) {
      setReminderMessage(
        'Notifications are blocked for LifePocket. Allow them in your phone settings, then turn this on again.',
      );
      return;
    }
    await mutate((db) => repo.updateSettings(db, { remindersEnabled: on }));
  }

  const [payday, setPayday] = useState<string>(settings.payday ?? '');
  const [essentials, setEssentials] = useState(toInput(settings.essentialsMinor, money));
  const [buffer, setBuffer] = useState(toInput(settings.bufferMinor, money));
  const [submitted, setSubmitted] = useState(false);
  const [saved, setSaved] = useState(false);

  const parse = (text: string) => (text.trim() === '' ? 0 : parseToMinor(text, settings.currency));
  const essentialsMinor = essentials.trim() === '' ? null : parseToMinor(essentials, settings.currency);
  const bufferMinor = parse(buffer);

  const errors = {
    payday:
      payday.trim() === ''
        ? null
        : (dateError(payday.trim()) ?? (payday.trim() <= today ? 'Pick a date after today' : null)),
    essentials: essentials.trim() !== '' && essentialsMinor === null ? 'Enter a valid amount' : null,
    buffer: bufferMinor === null ? 'Enter a valid amount' : null,
  };
  const valid = !errors.payday && !errors.essentials && !errors.buffer;

  async function save() {
    setSubmitted(true);
    setSaved(false);
    if (!valid) return;
    await mutate((db) =>
      repo.updateSettings(db, {
        payday: payday.trim() || null,
        essentialsMinor,
        bufferMinor: bufferMinor ?? 0,
      }),
    );
    setSaved(true);
  }

  function confirmWipe() {
    const message =
      'Every account, entry and bill on this phone will be removed. There is no backup, so this cannot be undone.';
    const run = () => void mutate((db) => repo.wipeAll(db));
    if (Platform.OS === 'web') {
      if (globalThis.confirm?.(`Delete all data? ${message}`)) run();
      return;
    }
    Alert.alert('Delete all data?', message, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete everything', style: 'destructive', onPress: run },
    ]);
  }

  return (
    <Screen>
      <BackHeader title="Settings" />

      <View
        style={{ backgroundColor: colors.primaryTint, borderRadius: radius.lg, padding: space.lg, gap: 4 }}>
        <Text style={{ fontSize: 15, fontWeight: '700', color: colors.onTint }}>Guest mode</Text>
        <Text style={{ fontSize: 13, lineHeight: 19, color: colors.tintInk }}>
          Your data is only on this phone. If you lose the phone or remove the app, it is gone. Cloud
          backup is not available yet.
        </Text>
      </View>

      <SectionTitle>Safe to Spend</SectionTitle>
      <DateField
        label="Next payday or funding date"
        value={payday}
        onChange={setPayday}
        today={today}
        min={addDays(today, 1)}
        optional
        hint="Your money is spread over the days up to the day before this date."
        error={submitted ? errors.payday : null}
      />
      <Field
        label={`Essentials still to buy before payday (${settings.currency})`}
        value={essentials}
        onChangeText={setEssentials}
        keyboardType="decimal-pad"
        placeholder="Not set"
        hint="Food, transport and similar. Do not include the bills listed under Life."
        error={submitted ? errors.essentials : null}
      />
      <Field
        label={`Safety buffer (${settings.currency})`}
        value={buffer}
        onChangeText={setBuffer}
        keyboardType="decimal-pad"
        placeholder="0"
        hint={
          bufferMinor !== null && bufferMinor > 0
            ? `A cushion for surprises. LifePocket plans your spending as if you had ${money(bufferMinor)} less, so an unexpected cost does not upset the rest of your month.`
            : 'A cushion for surprises, such as a higher fare or a sudden gift. LifePocket plans your spending as if you did not have this money. Leave it at 0 if you do not want one.'
        }
        error={submitted ? errors.buffer : null}
      />
      <Button label="Save" onPress={() => void save()} />
      {saved ? <Muted style={{ textAlign: 'center' }}>Saved. Your daily amount has been updated.</Muted> : null}

      <SectionTitle>Bill reminders</SectionTitle>
      {remindersSupported ? (
        <>
          <Chips
            options={[
              { value: 'off', label: 'Off' },
              { value: 'on', label: 'On' },
            ]}
            value={settings.remindersEnabled ? 'on' : 'off'}
            onChange={(v) => void setReminders(v === 'on')}
          />
          {settings.remindersEnabled ? (
            <Chips
              label="When"
              options={[
                { value: '0', label: 'On the day' },
                { value: '1', label: 'The day before' },
                { value: '3', label: '3 days before' },
              ]}
              value={String(settings.remindDaysBefore)}
              onChange={(v) => void mutate((db) => repo.updateSettings(db, { remindDaysBefore: Number(v) }))}
            />
          ) : null}
          {reminderMessage ? <Muted style={{ color: colors.warnInk }}>{reminderMessage}</Muted> : null}
          <Muted>
            Arrives at 9 am. The notification never shows the bill name or amount, so nothing private
            appears on a locked screen.
          </Muted>
        </>
      ) : (
        <Muted>Reminders work in the phone app only, not in a browser.</Muted>
      )}

      <SectionTitle>Appearance</SectionTitle>
      <Chips
        options={[
          { value: 'dark', label: 'Dark' },
          { value: 'light', label: 'Day' },
        ]}
        value={settings.theme}
        onChange={(v) => void mutate((db) => repo.updateSettings(db, { theme: v }))}
      />

      <SectionTitle>Categories</SectionTitle>
      <Card>
        <Row
          title="Manage categories"
          subtitle="Add, rename or archive the categories you pick from"
          onPress={() => router.push('/categories')}
          last
        />
      </Card>

      <SectionTitle>App lock</SectionTitle>
      {appLockSupported ? (
        <>
          <Chips
            options={[
              { value: 'off', label: 'Off' },
              { value: 'on', label: 'On' },
            ]}
            value={settings.appLock ? 'on' : 'off'}
            onChange={(v) => void setAppLock(v === 'on')}
          />
          {lockMessage ? <Muted style={{ color: colors.warnInk }}>{lockMessage}</Muted> : null}
          <Muted>
            Asks for your fingerprint, face or phone PIN when you open LifePocket, and again after it has
            been in the background for 30 seconds.
          </Muted>
        </>
      ) : (
        <Muted>App lock works in the phone app only, not in a browser.</Muted>
      )}

      <SectionTitle>About this ledger</SectionTitle>
      <Card>
        <Row title="Currency" right={<Muted>{settings.currency} · fixed</Muted>} />
        <Row title="Time zone" right={<Muted>{settings.timezone}</Muted>} />
        <Row
          title="Storage"
          subtitle={
            encrypted
              ? 'Encrypted on this phone'
              : 'Not encrypted in this build. Encryption needs the installed LifePocket app.'
          }
          subtitleWarn={!encrypted}
          last
        />
      </Card>

      <SectionTitle>Your data</SectionTitle>
      <Button label="Delete all data on this phone" variant="danger" onPress={confirmWipe} />
      <Button label="Done" variant="ghost" onPress={() => goBack()} />
    </Screen>
  );
}
