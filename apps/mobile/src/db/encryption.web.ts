import type { SQLiteDatabase } from 'expo-sqlite';

export type EncryptionState = 'encrypted' | 'plain';

/** Browsers have no SQLCipher and no key store; the web build is for development only. */
export function encryptionState(): EncryptionState {
  return 'plain';
}

export async function unlockDatabase(_db: SQLiteDatabase): Promise<void> {}

export async function forgetDatabaseKey(): Promise<void> {}
