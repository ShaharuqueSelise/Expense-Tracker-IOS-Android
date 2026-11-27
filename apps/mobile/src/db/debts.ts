import {
  type LocalDate,
  assertPositiveMinor,
  assertRepaymentAllowed,
} from '@lifepocket/financial-engine';
import { randomUUID } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';

import { insertTransaction } from './repo';

/** `lent`: someone owes you. `borrowed`: you owe someone. */
export type DebtDirection = 'lent' | 'borrowed';

export interface DebtRow {
  id: string;
  direction: DebtDirection;
  contactLabel: string;
  principalMinor: number;
  startedOn: LocalDate;
  dueOn: LocalDate | null;
}

export interface DebtItem {
  id: string;
  direction: DebtDirection;
  contactLabel: string;
  itemName: string;
  startedOn: LocalDate;
  dueOn: LocalDate | null;
  status: 'out' | 'returned';
}

const now = () => new Date().toISOString();

export async function listDebts(db: SQLiteDatabase): Promise<DebtRow[]> {
  const rows = await db.getAllAsync<{
    id: string;
    direction: DebtDirection;
    contact_label: string;
    principal_minor: number;
    started_on: string;
    due_on: string | null;
  }>(
    `SELECT id, direction, contact_label, principal_minor, started_on, due_on
       FROM debts WHERE deleted_at IS NULL ORDER BY created_at DESC`,
  );
  return rows.map((r) => ({
    id: r.id,
    direction: r.direction,
    contactLabel: r.contact_label,
    principalMinor: r.principal_minor,
    startedOn: r.started_on,
    dueOn: r.due_on,
  }));
}

/**
 * Record money lent or borrowed. The debt and the cash movement are written
 * together, so cash and what is owed can never disagree (BR08).
 */
export async function addDebt(
  db: SQLiteDatabase,
  input: {
    direction: DebtDirection;
    contactLabel: string;
    principalMinor: number;
    accountId: string;
    startedOn: LocalDate;
    dueOn: LocalDate | null;
  },
): Promise<void> {
  assertPositiveMinor(input.principalMinor, 'amount');
  const id = randomUUID();
  const ts = now();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO debts (id, direction, contact_label, principal_minor, started_on, due_on, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      input.direction,
      input.contactLabel.trim(),
      input.principalMinor,
      input.startedOn,
      input.dueOn,
      ts,
      ts,
    );
    await insertTransaction(db, {
      id: randomUUID(),
      kind: input.direction === 'lent' ? 'lend' : 'borrow',
      amountMinor: input.principalMinor,
      accountId: input.accountId,
      occurredOn: input.startedOn,
      note: input.contactLabel,
      debtId: id,
    });
  });
}

/**
 * Record a repayment of principal. What is still owed is read inside the same
 * database transaction, so two quick taps cannot overpay the debt.
 */
export async function addRepayment(
  db: SQLiteDatabase,
  input: { debtId: string; amountMinor: number; accountId: string; paidOn: LocalDate },
): Promise<void> {
  await db.withTransactionAsync(async () => {
    const debt = await db.getFirstAsync<{
      direction: DebtDirection;
      contact_label: string;
      principal_minor: number;
    }>(
      'SELECT direction, contact_label, principal_minor FROM debts WHERE id = ? AND deleted_at IS NULL',
      input.debtId,
    );
    if (!debt) throw new Error('This record no longer exists.');
    const repaid = await db.getAllAsync<{ amount_minor: number }>(
      `SELECT amount_minor FROM transactions
        WHERE debt_id = ? AND deleted_at IS NULL AND kind IN ('repayment_in', 'repayment_out')`,
      input.debtId,
    );
    assertRepaymentAllowed(
      {
        direction: debt.direction,
        principalMinor: debt.principal_minor,
        repaymentsMinor: repaid.map((r) => r.amount_minor),
      },
      input.amountMinor,
    );
    await insertTransaction(db, {
      id: randomUUID(),
      kind: debt.direction === 'lent' ? 'repayment_in' : 'repayment_out',
      amountMinor: input.amountMinor,
      accountId: input.accountId,
      occurredOn: input.paidOn,
      note: debt.contact_label,
      debtId: input.debtId,
    });
  });
}

/** Remove a debt together with every cash movement recorded for it. */
export async function deleteDebt(db: SQLiteDatabase, id: string): Promise<void> {
  const ts = now();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      'UPDATE transactions SET deleted_at = ?, updated_at = ?, version = version + 1 WHERE debt_id = ? AND deleted_at IS NULL',
      ts,
      ts,
      id,
    );
    await db.runAsync(
      'UPDATE debts SET deleted_at = ?, updated_at = ?, version = version + 1 WHERE id = ?',
      ts,
      ts,
      id,
    );
  });
}

export async function listDebtItems(db: SQLiteDatabase): Promise<DebtItem[]> {
  const rows = await db.getAllAsync<{
    id: string;
    direction: DebtDirection;
    contact_label: string;
    item_name: string;
    started_on: string;
    due_on: string | null;
    status: DebtItem['status'];
  }>(
    `SELECT id, direction, contact_label, item_name, started_on, due_on, status
       FROM debt_items WHERE deleted_at IS NULL ORDER BY status, created_at DESC`,
  );
  return rows.map((r) => ({
    id: r.id,
    direction: r.direction,
    contactLabel: r.contact_label,
    itemName: r.item_name,
    startedOn: r.started_on,
    dueOn: r.due_on,
    status: r.status,
  }));
}

/** A lent or borrowed object. It never touches money. */
export async function addDebtItem(
  db: SQLiteDatabase,
  input: {
    direction: DebtDirection;
    contactLabel: string;
    itemName: string;
    startedOn: LocalDate;
    dueOn: LocalDate | null;
  },
): Promise<void> {
  const ts = now();
  await db.runAsync(
    `INSERT INTO debt_items (id, direction, contact_label, item_name, started_on, due_on, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    randomUUID(),
    input.direction,
    input.contactLabel.trim(),
    input.itemName.trim(),
    input.startedOn,
    input.dueOn,
    ts,
    ts,
  );
}

export async function setDebtItemReturned(db: SQLiteDatabase, id: string): Promise<void> {
  await db.runAsync(
    "UPDATE debt_items SET status = 'returned', updated_at = ?, version = version + 1 WHERE id = ?",
    now(),
    id,
  );
}

export async function deleteDebtItem(db: SQLiteDatabase, id: string): Promise<void> {
  const ts = now();
  await db.runAsync(
    'UPDATE debt_items SET deleted_at = ?, updated_at = ?, version = version + 1 WHERE id = ?',
    ts,
    ts,
    id,
  );
}
