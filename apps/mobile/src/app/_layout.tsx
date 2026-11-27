import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { SQLiteProvider, deleteDatabaseAsync } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Alert, Platform, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AppLock } from '@/app-lock';
import { forgetDatabaseKey } from '@/db/encryption';
import { DATABASE_NAME, migrate } from '@/db/schema';
import { Onboarding } from '@/onboarding';
import { LedgerProvider, useLedgerContext } from '@/state/ledger';
import { DEFAULT_THEME, colors, setActiveTheme, space } from '@/theme';
import { Button } from '@/ui';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [failure, setFailure] = useState<Error | null>(null);
  // Changing the key remounts the provider, which reopens the database.
  const [attempt, setAttempt] = useState(0);

  if (failure) {
    return (
      <SafeAreaProvider>
        <DatabaseProblem
          onRetry={() => {
            setFailure(null);
            setAttempt((n) => n + 1);
          }}
        />
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <SQLiteProvider
        key={attempt}
        databaseName={DATABASE_NAME}
        onInit={migrate}
        onError={(error) => {
          // The message can name a file path but never contains user data.
          console.error('Database failed to open', error.message);
          void SplashScreen.hideAsync();
          setFailure(error);
        }}>
        <LedgerProvider>
          <Gate />
        </LedgerProvider>
      </SQLiteProvider>
    </SafeAreaProvider>
  );
}

/**
 * Shown when the database cannot be opened, for example when its key is gone
 * after restoring the phone from a backup. Nothing is erased unless the user
 * asks for it and confirms.
 */
function DatabaseProblem({ onRetry }: { onRetry: () => void }) {
  const [busy, setBusy] = useState(false);

  async function erase() {
    setBusy(true);
    try {
      await deleteDatabaseAsync(DATABASE_NAME);
      await forgetDatabaseKey();
    } catch (error) {
      console.error('Could not erase the database', error instanceof Error ? error.message : error);
    } finally {
      setBusy(false);
      onRetry();
    }
  }

  function confirmErase() {
    const message =
      'Everything recorded in LifePocket on this phone will be removed for good. Only do this if trying again does not help.';
    if (Platform.OS === 'web') {
      if (globalThis.confirm?.(`Erase and start again? ${message}`)) void erase();
      return;
    }
    Alert.alert('Erase and start again?', message, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Erase everything', style: 'destructive', onPress: () => void erase() },
    ]);
  }

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: colors.ground,
        justifyContent: 'center',
        padding: space.xxl,
        gap: space.lg,
      }}>
      <Text accessibilityRole="header" style={{ fontSize: 24, fontWeight: '700', color: colors.ink }}>
        LifePocket could not open your records
      </Text>
      <Text style={{ fontSize: 15, lineHeight: 22, color: colors.muted }}>
        Your records are stored encrypted on this phone, and the app could not unlock them. This can
        happen after restoring the phone from a backup or moving to a new phone, because the key never
        leaves the original device.
      </Text>
      <Button label="Try again" onPress={onRetry} disabled={busy} />
      <Button label="Erase and start again" variant="danger" onPress={confirmErase} disabled={busy} />
    </View>
  );
}

/** Loading -> first-run setup -> the app. Setup is not a route, so it cannot be deep-linked past. */
function Gate() {
  const { ledger } = useLedgerContext();

  useEffect(() => {
    if (ledger !== undefined) void SplashScreen.hideAsync();
  }, [ledger]);

  if (ledger === undefined) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.primaryDark, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: colors.white, fontSize: 20, fontWeight: '700' }}>LifePocket</Text>
      </View>
    );
  }
  // Colours are read while rendering, so the appearance is set before any
  // screen below renders. Before setup there are no settings yet: use the default.
  const theme = ledger?.settings.theme ?? DEFAULT_THEME;
  setActiveTheme(theme);

  if (ledger === null) return <Onboarding key={theme} />;

  // The key remounts every screen when the appearance changes, so nothing
  // keeps a colour from the previous one.
  return (
    <View key={theme} style={{ flex: 1, backgroundColor: colors.ground }}>
      <StatusBar style={theme === 'dark' ? 'light' : 'dark'} />
      <AppLock enabled={ledger.settings.appLock}>
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.ground } }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="quick-add" options={{ presentation: 'modal' }} />
        </Stack>
      </AppLock>
    </View>
  );
}
