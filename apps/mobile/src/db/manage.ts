import { type LocalDate, assertPositiveMinor } from '@lifepocket/financial-engine';
import { randomUUID } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';

import type { AccountType } from './repo';

/** Edits to things that already exist: bills, accounts and categories. */

const now = () => new Date().toISOString();

// ---------- bills ----------

export interface BillChanges {
  title: string;
  expectedMinor: number;
  dueOn: LocalDate;
  essential: boolean;
}

/** Change one unpaid bill. A paid bill is history and is left alone. */
export async function updateObligation(db: SQLiteDatabase, id: string, changes: BillChanges): Promise<void> {
  assertPositiveMinor(changes.expectedMinor, 'expected cost');
  const result = await db.runAsync(
    `UPDATE obligations
        SET title = ?, expected_minor = ?, due_on = ?, essential = ?, updated_at = ?, version = version + 1
      WHERE id = ? AND status <> 'paid' AND deleted_at IS NULL`,
    changes.title.trim(),
    changes.expectedMinor,
    changes.dueOn,
    changes.essential ? 1 : 0,
    now(),
    id,
  );
  if (result.changes === 0) throw new Error('This bill can no longer be changed.');
}

/**
 * Change a repeating bill from one occurrence onward: the rule itself, plus
 * every unpaid occurrence dated on or after `fromDue`. Earlier and paid
 * occurrences keep what they had. Due dates are not touched, because moving
 * the pattern would change each occurrence's identity.
 */
export async function updateSeriesFrom(
  db: SQLiteDatabase,
  seriesId: string,
  fromDue: LocalDate,
  changes: Omit<BillChanges, 'dueOn'>,
): Promise<void> {
  assertPositiveMinor(changes.expectedMinor, 'expected cost');
  const ts = now();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `UPDATE bill_series
          SET title = ?, expected_minor = ?, essential = ?, updated_at = ?, version = version + 1
        WHERE id = ?`,
      changes.title.trim(),
      changes.expectedMinor,
      changes.essential ? 1 : 0,
      ts,
      seriesId,
    );
    await db.runAsync(
      `UPDATE obligations
          SET title = ?, expected_minor = ?, essential = ?, updated_at = ?, version = version + 1
        WHERE series_id = ? AND due_on >= ? AND status <> 'paid' AND deleted_at IS NULL`,
      changes.title.trim(),
      changes.expectedMinor,
      changes.essential ? 1 : 0,
      ts,
      seriesId,
      fromDue,
    );
  });
}

// ---------- accounts ----------

export async function updateAccount(
  db: SQLiteDatabase,
  id: string,
  changes: { name: string; type: AccountType; eligible: boolean },
): Promise<void> {
  await db.runAsync(
    'UPDATE accounts SET name = ?, type = ?, eligible = ?, updated_at = ?, version = version + 1 WHERE id = ?',
    changes.name.trim(),
    changes.type,
    changes.eligible ? 1 : 0,
    now(),
    id,
  );
}

/**
 * Hide an account. Its entries stay in history under its name. The balance
 * must be zero first: an archived account drops out of every total, so money
 * left in it would silently vanish from the user's picture.
 */
export async function archiveAccount(db: SQLiteDatabase, id: string): Promise<void> {
  const ts = now();
  await db.runAsync(
    'UPDATE accounts SET archived_at = ?, updated_at = ?, version = version + 1 WHERE id = ? AND archived_at IS NULL',
    ts,
    ts,
    id,
  );
}

// ---------- categories ----------

export async function addCategory(
  db: SQLiteDatabase,
  input: { name: string; direction: 'expense' | 'income'; essential: boolean },
): Promise<void> {
  const next = await db.getFirstAsync<{ n: number }>('SELECT COALESCE(MAX(sort), -1) + 1 AS n FROM categories');
  await db.runAsync(
    'INSERT INTO categories (id, name, direction, essential, sort) VALUES (?, ?, ?, ?, ?)',
    randomUUID(),
    input.name.trim(),
    input.direction,
    input.essential ? 1 : 0,
    next?.n ?? 0,
  );
}

export async function updateCategory(
  db: SQLiteDatabase,
  id: string,
  changes: { name: string; essential: boolean },
): Promise<void> {
  await db.runAsync(
    'UPDATE categories SET name = ?, essential = ? WHERE id = ?',
    changes.name.trim(),
    changes.essential ? 1 : 0,
    id,
  );
}

/** Hide a category from pickers. Old entries keep it, and its budget is removed. */
export async function archiveCategory(db: SQLiteDatabase, id: string): Promise<void> {
  await db.withTransactionAsync(async () => {
    await db.runAsync('UPDATE categories SET archived_at = ? WHERE id = ? AND archived_at IS NULL', now(), id);
    await db.runAsync('DELETE FROM budgets WHERE category_id = ?', id);
  });
}

// ---------- savings goals ----------

/** Change a goal's name, target or deadline. What is already reserved stays reserved. */
export async function updateGoal(
  db: SQLiteDatabase,
  id: string,
  changes: { name: string; targetMinor: number; targetDate: LocalDate | null },
): Promise<void> {
  assertPositiveMinor(changes.targetMinor, 'target');
  const result = await db.runAsync(
    `UPDATE savings_goals SET name = ?, target_minor = ?, target_date = ?, updated_at = ?, version = version + 1
      WHERE id = ? AND deleted_at IS NULL`,
    changes.name.trim(),
    changes.targetMinor,
    changes.targetDate,
    now(),
    id,
  );
  if (result.changes === 0) throw new Error('This goal no longer exists.');
}
