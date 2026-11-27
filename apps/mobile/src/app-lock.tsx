import { Ionicons } from '@expo/vector-icons';
import * as LocalAuthentication from 'expo-local-authentication';
import { type PropsWithChildren, useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Pressable, Text, View } from 'react-native';

import { colors, radius, space, themedStyles } from '@/theme';

/** App lock exists on phones; the web build uses app-lock.web.tsx. */
export const appLockSupported = true;

/** Lock again after the app has been in the background this long. */
const RELOCK_AFTER_MS = 30_000;

/** True when the phone has a screen lock (PIN, pattern, fingerprint or face) to check against. */
export async function canUseAppLock(): Promise<boolean> {
  const level = await LocalAuthentication.getEnrolledLevelAsync();
  return level !== LocalAuthentication.SecurityLevel.NONE;
}

/** Ask the phone to check who is holding it. The app never sees the fingerprint or PIN. */
export async function confirmIdentity(promptMessage: string): Promise<boolean> {
  const result = await LocalAuthentication.authenticateAsync({ promptMessage });
  return result.success;
}

/**
 * Covers the app until the phone confirms the user. This is a privacy screen
 * for someone picking up an unlocked phone; it is not what protects the data
 * at rest (the encrypted database does that) and it is not a cloud sign-in.
 *
 * The children stay mounted underneath so nothing is lost while locked.
 */
export function AppLock({ enabled, children }: PropsWithChildren<{ enabled: boolean }>) {
  // Locked from the first frame when the lock was already on at launch.
  const [locked, setLocked] = useState(enabled);
  // Hidden while the app is not in front, so the app switcher shows no figures.
  const [covered, setCovered] = useState(false);
  const leftAt = useRef<number | null>(null);
  const prompting = useRef(false);

  const unlock = useCallback(async () => {
    if (prompting.current) return;
    prompting.current = true;
    try {
      if (await confirmIdentity('Unlock LifePocket')) setLocked(false);
    } catch {
      // Stay locked; the button lets the user try again.
    } finally {
      prompting.current = false;
    }
  }, []);

  useEffect(() => {
    if (!enabled) {
      setLocked(false);
      setCovered(false);
      return;
    }
    const sub = AppState.addEventListener('change', (state) => {
      // The system's own unlock sheet briefly takes focus; that is not "leaving".
      if (prompting.current) return;
      if (state === 'active') {
        setCovered(false);
        if (leftAt.current !== null && Date.now() - leftAt.current > RELOCK_AFTER_MS) setLocked(true);
        leftAt.current = null;
      } else {
        setCovered(true);
        if (state === 'background' && leftAt.current === null) leftAt.current = Date.now();
      }
    });
    return () => sub.remove();
  }, [enabled]);

  useEffect(() => {
    if (enabled && locked && AppState.currentState === 'active') void unlock();
  }, [enabled, locked, unlock]);

  const hidden = enabled && (locked || covered);

  return (
    <View style={styles.fill}>
      <View
        style={styles.fill}
        accessibilityElementsHidden={hidden}
        importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}>
        {children}
      </View>
      {hidden ? (
        <View style={styles.cover} accessibilityViewIsModal>
          <View style={styles.mark}>
            <Ionicons name="lock-closed" size={26} color={colors.primaryDark} />
          </View>
          <Text accessibilityRole="header" style={styles.title}>
            LifePocket is locked
          </Text>
          {locked ? (
            <Pressable accessibilityRole="button" onPress={() => void unlock()} style={styles.button}>
              <Text style={styles.buttonLabel}>Unlock</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = themedStyles(() => ({
  fill: { flex: 1 },
  cover: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: colors.primaryDark,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.lg,
    padding: space.xxl,
  },
  mark: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: colors.white, fontSize: 20, fontWeight: '700' },
  button: {
    minHeight: 54,
    minWidth: 200,
    borderRadius: radius.lg,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.xxl,
  },
  buttonLabel: { color: colors.primaryDark, fontSize: 16, fontWeight: '700' },
}));
