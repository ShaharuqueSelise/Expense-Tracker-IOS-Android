import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { SQLiteProvider } from 'expo-sqlite';
import { useEffect } from 'react';
import { Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { DATABASE_NAME, migrate } from '@/db/schema';
import { Onboarding } from '@/onboarding';
import { LedgerProvider, useLedgerContext } from '@/state/ledger';
import { colors } from '@/theme';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <SQLiteProvider databaseName={DATABASE_NAME} onInit={migrate} onError={logDatabaseError}>
        <LedgerProvider>
          <StatusBar style="dark" />
          <Gate />
        </LedgerProvider>
      </SQLiteProvider>
    </SafeAreaProvider>
  );
}

function logDatabaseError(error: Error) {
  console.error('Database failed to open', error.message);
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
  if (ledger === null) return <Onboarding />;

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.ground } }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="quick-add" options={{ presentation: 'modal' }} />
    </Stack>
  );
}
