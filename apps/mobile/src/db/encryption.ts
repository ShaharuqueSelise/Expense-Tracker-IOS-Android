import { getRandomBytesAsync } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import type { SQLiteDatabase } from 'expo-sqlite';

/** Name of the database key inside the phone's protected key store. */
const KEY_NAME = 'lifepocket.db.key';

export type EncryptionState = 'encrypted' | 'plain';

let state: EncryptionState = 'plain';

/** Whether the open database is really encrypted, as reported by SQLCipher. */
export function encryptionState(): EncryptionState {
  return state;
}

/**
 * Unlock the database. Must be the very first thing done on a new connection,
 * before any read or migration.
 *
 * The key is 256 random bits made on first launch and kept only in the phone's
 * key store (Keychain / Keystore), never in the app's files, never logged and
 * never sent anywhere. "This device only" also keeps it out of cloud backups.
 * The cost is deliberate: if the key is lost, the data cannot be opened.
 *
 * In Expo Go there is no SQLCipher, so the key statement does nothing and the
 * database stays plain. `cipher_version` tells the two cases apart, so the app
 * never claims encryption it does not have.
 */
export async function unlockDatabase(db: SQLiteDatabase): Promise<void> {
  if (!(await SecureStore.isAvailableAsync())) {
    state = 'plain';
    return;
  }
  const options = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
  let key = await SecureStore.getItemAsync(KEY_NAME, options);
  if (key === null) {
    const bytes = await getRandomBytesAsync(32);
    key = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    await SecureStore.setItemAsync(KEY_NAME, key, options);
  }
  // The key goes into a PRAGMA, which cannot take bound parameters, so it is
  // checked to be exactly 64 hex characters before it is placed in the SQL.
  if (!/^[0-9a-f]{64}$/.test(key)) {
    throw new Error('The stored database key is damaged.');
  }
  await db.execAsync(`PRAGMA key = "x'${key}'";`);
  const row = await db.getFirstAsync<{ cipher_version?: string }>('PRAGMA cipher_version');
  state = row?.cipher_version ? 'encrypted' : 'plain';
}

/** Forget the key. Only used together with erasing the database itself. */
export async function forgetDatabaseKey(): Promise<void> {
  if (await SecureStore.isAvailableAsync()) await SecureStore.deleteItemAsync(KEY_NAME);
}
