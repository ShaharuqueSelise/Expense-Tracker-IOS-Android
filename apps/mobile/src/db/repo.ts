import {
  type LocalDate,
  type SeriesRecurrence,
  type Transaction,
  type TransactionKind,
  addDays,
  assertPositiveMinor,
  occurrenceDates,
  validateTransaction,
} from '@lifepocket/financial-engine';
import { randomUUID } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';

export type AccountType = 'cash' | 'bank' | 'mobile_wallet';

export interface Settings {
  currency: string;
  timezone: string;
  payday: LocalDate | null;
  essentialsMinor: number | null;
  bufferMinor: number;
  reserveMinor: number;
  onboarded: boolean;
  remindersEnabled: boolean;
  /** 0 = on the due day, 1 = the day before, and so on. */
  remindDaysBefore: number;
  /** Ask for fingerprint, face or PIN before showing anything. */
  appLock: boolean;
  /** Appearance: dark by default, 'light' is the Day mode. */
  theme: 'dark' | 'light';
}

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  /** Counted as cash for Safe to Spend. */
  eligible: boolean;
  /** Hidden from pickers and lists; kept so old entries still show its name. */
  archived: boolean;
}

export interface Category {
  id: string;
  name: string;
  direction: 'expense' | 'income';
  essential: boolean;
  archived: boolean;
}

export interface Obligation {
  id: string;
  title: string;
  expectedMinor: number;
  dueOn: LocalDate;
  essential: boolean;
  status: 'open' | 'paid' | 'skipped';
  /** Set when this bill is one occurrence of a repeating series. */
  seriesId: string | null;
  recurrence: SeriesRecurrence | null;
}

export interface LedgerTransaction extends Transaction {
  note: string | null;
  obligationId: string | null;
  debtId: string | null;
  createdAt: string;
}

const now = () => new Date().toISOString();

const DEFAULT_CATEGORIES: Array<[name: string, direction: 'expense' | 'income', essential: 0 | 1]> = [
  ['Food', 'expense', 1],
  ['Transport', 'expense', 1],
  ['Bills', 'expense', 1],
  ['Rent', 'expense', 1],
  ['Fun', 'expense', 0],
  ['Other', 'expense', 0],
  ['Salary', 'income', 0],
  ['Other income', 'income', 0],
];

// ---------- reads ----------

export async function getSettings(db: SQLiteDatabase): Promise<Settings | null> {
  const r = await db.getFirstAsync<{
    currency: string;
    timezone: string;
    payday: string | null;
    essentials_minor: number | null;
    buffer_minor: number;
    reserve_minor: number;
    onboarded: number;
    reminders_enabled: number;
    remind_days_before: number;
    app_lock: number;
    theme: 'dark' | 'light';
  }>('SELECT * FROM settings WHERE id = 1');
  if (!r) return null;
  return {
    currency: r.currency,
    timezone: r.timezone,
    payday: r.payday,
    essentialsMinor: r.essentials_minor,
    bufferMinor: r.buffer_minor,
    reserveMinor: r.reserve_minor,
    onboarded: r.onboarded === 1,
    remindersEnabled: r.reminders_enabled === 1,
    remindDaysBefore: r.remind_days_before,
    appLock: r.app_lock === 1,
    theme: r.theme === 'light' ? 'light' : 'dark',
  };
}

/**
 * Every account, archived ones included. History still needs the name of an
 * account or category after it is archived, so callers filter on `archived`
 * for pickers and lists rather than losing the rows here.
 */
export async function listAccounts(db: SQLiteDatabase): Promise<Account[]> {
  const rows = await db.getAllAsync<{
    id: string;
    name: string;
    type: AccountType;
    eligible: number;
    archived_at: string | null;
  }>('SELECT id, name, type, eligible, archived_at FROM accounts ORDER BY created_at');
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    type: r.type,
    eligible: r.eligible === 1,
    archived: r.archived_at !== null,
  }));
}

export async function listCategories(db: SQLiteDatabase): Promise<Category[]> {
  const rows = await db.getAllAsync<{
    id: string;
    name: string;
    direction: 'expense' | 'income';
    essential: number;
    archived_at: string | null;
  }>('SELECT id, name, direction, essential, archived_at FROM categories ORDER BY sort, name');
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    direction: r.direction,
    essential: r.essential === 1,
    archived: r.archived_at !== null,
  }));
}

export async function listTransactions(db: SQLiteDatabase): Promise<LedgerTransaction[]> {
  const rows = await db.getAllAsync<{
    id: string;
    kind: TransactionKind;
    amount_minor: number;
    account_id: string;
    to_account_id: string | null;
    category_id: string | null;
    occurred_on: string;
    note: string | null;
    obligation_id: string | null;
    debt_id: string | null;
    created_at: string;
  }>(
    `SELECT id, kind, amount_minor, account_id, to_account_id, category_id, occurred_on, note,
            obligation_id, debt_id, created_at
       FROM transactions WHERE deleted_at IS NULL
      ORDER BY occurred_on DESC, created_at DESC`,
  );
  return rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    amountMinor: r.amount_minor,
    accountId: r.account_id,
    toAccountId: r.to_account_id,
    categoryId: r.category_id,
    occurredOn: r.occurred_on,
    note: r.note,
    obligationId: r.obligation_id,
    debtId: r.debt_id,
    createdAt: r.created_at,
  }));
}

export async function listObligations(db: SQLiteDatabase): Promise<Obligation[]> {
  const rows = await db.getAllAsync<{
    id: string;
    title: string;
    expected_minor: number;
    due_on: string;
    essential: number;
    status: Obligation['status'];
    series_id: string | null;
    recurrence: SeriesRecurrence | null;
  }>(
    `SELECT o.id, o.title, o.expected_minor, o.due_on, o.essential, o.status, o.series_id,
            CASE WHEN s.ended_on IS NULL THEN s.recurrence END AS recurrence
       FROM obligations o LEFT JOIN bill_series s ON s.id = o.series_id
      WHERE o.deleted_at IS NULL ORDER BY o.due_on, o.created_at`,
  );
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    expectedMinor: r.expected_minor,
    dueOn: r.due_on,
    essential: r.essential === 1,
    status: r.status,
    seriesId: r.series_id,
    recurrence: r.recurrence,
  }));
}

// ---------- repeating bills ----------

/** Start a repeating bill. Its occurrences are created by `materializeSeries`. */
export async function addSeries(
  db: SQLiteDatabase,
  input: {
    title: string;
    expectedMinor: number;
    essential: boolean;
    recurrence: SeriesRecurrence;
    startOn: LocalDate;
  },
): Promise<void> {
  assertPositiveMinor(input.expectedMinor, 'expected cost');
  const ts = now();
  await db.runAsync(
    `INSERT INTO bill_series (id, title, expected_minor, essential, recurrence, start_on, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    randomUUID(),
    input.title.trim(),
    input.expectedMinor,
    input.essential ? 1 : 0,
    input.recurrence,
    input.startOn,
    ts,
    ts,
  );
}

/**
 * Create the occurrences of every active series that fall due up to `through`.
 * Safe to call on every load: it only looks past the latest occurrence each
 * series already has, and the unique index ignores anything that exists.
 */
export async function materializeSeries(db: SQLiteDatabase, through: LocalDate): Promise<void> {
  const series = await db.getAllAsync<{
    id: string;
    title: string;
    expected_minor: number;
    essential: number;
    recurrence: SeriesRecurrence;
    start_on: string;
    ended_on: string | null;
    latest: string | null;
  }>(
    `SELECT s.id, s.title, s.expected_minor, s.essential, s.recurrence, s.start_on, s.ended_on,
            (SELECT MAX(o.due_on) FROM obligations o WHERE o.series_id = s.id) AS latest
       FROM bill_series s`,
  );
  for (const s of series) {
    const until = s.ended_on !== null && s.ended_on < through ? s.ended_on : through;
    const from = s.latest === null ? s.start_on : addDays(s.latest, 1);
    if (from > until) continue;
    const dates = occurrenceDates(s.start_on, s.recurrence, from, until);
    if (dates.length === 0) continue;
    const ts = now();
    await db.withTransactionAsync(async () => {
      for (const dueOn of dates) {
        await db.runAsync(
          `INSERT OR IGNORE INTO obligations
             (id, title, expected_minor, due_on, essential, series_id, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          randomUUID(),
          s.title,
          s.expected_minor,
          dueOn,
          s.essential,
          s.id,
          ts,
          ts,
        );
      }
    });
  }
}

/**
 * Make `lastDue` the final occurrence of a series: nothing new is generated
 * after it, and unpaid occurrences dated later are removed. That occurrence,
 * and anything earlier or already paid, stays.
 */
export async function stopSeries(db: SQLiteDatabase, seriesId: string, lastDue: LocalDate): Promise<void> {
  const ts = now();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      'UPDATE bill_series SET ended_on = ?, updated_at = ?, version = version + 1 WHERE id = ? AND ended_on IS NULL',
      lastDue,
      ts,
      seriesId,
    );
    await db.runAsync(
      `UPDATE obligations SET deleted_at = ?, updated_at = ?, version = version + 1
        WHERE series_id = ? AND due_on > ? AND status = 'open' AND deleted_at IS NULL`,
      ts,
      ts,
      seriesId,
      lastDue,
    );
  });
}

// ---------- writes ----------

export interface SetupInput {
  currency: string;
  timezone: string;
  accountName: string;
  accountType: AccountType;
  openingMinor: number;
  payday: LocalDate | null;
  today: LocalDate;
}

/** First-run setup: settings, default categories, first account and its opening balance. */
export async function completeSetup(db: SQLiteDatabase, input: SetupInput): Promise<void> {
  const accountId = randomUUID();
  const ts = now();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO settings (id, currency, timezone, payday, onboarded) VALUES (1, ?, ?, ?, 1)
       ON CONFLICT (id) DO UPDATE SET currency = excluded.currency, timezone = excluded.timezone,
         payday = excluded.payday, onboarded = 1`,
      input.currency,
      input.timezone,
      input.payday,
    );
    const existing = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM categories');
    if ((existing?.n ?? 0) === 0) {
      let sort = 0;
      for (const [name, direction, essential] of DEFAULT_CATEGORIES) {
        await db.runAsync(
          'INSERT INTO categories (id, name, direction, essential, sort) VALUES (?, ?, ?, ?, ?)',
          randomUUID(),
          name,
          direction,
          essential,
          sort++,
        );
      }
    }
    await insertAccount(db, accountId, input.accountName, input.accountType, ts);
    if (input.openingMinor !== 0) {
      await insertTransaction(db, {
        id: randomUUID(),
        kind: 'opening',
        amountMinor: input.openingMinor,
        accountId,
        occurredOn: input.today,
      });
    }
  });
}

async function insertAccount(
  db: SQLiteDatabase,
  id: string,
  name: string,
  type: AccountType,
  ts: string,
): Promise<void> {
  await db.runAsync(
    'INSERT INTO accounts (id, name, type, eligible, created_at, updated_at) VALUES (?, ?, ?, 1, ?, ?)',
    id,
    name.trim(),
    type,
    ts,
    ts,
  );
}

export async function addAccount(
  db: SQLiteDatabase,
  input: { name: string; type: AccountType; openingMinor: number; today: LocalDate },
): Promise<void> {
  const id = randomUUID();
  await db.withTransactionAsync(async () => {
    await insertAccount(db, id, input.name, input.type, now());
    if (input.openingMinor !== 0) {
      await insertTransaction(db, {
        id: randomUUID(),
        kind: 'opening',
        amountMinor: input.openingMinor,
        accountId: id,
        occurredOn: input.today,
      });
    }
  });
}

type NewTransaction = Transaction & {
  note?: string | null;
  obligationId?: string | null;
  debtId?: string | null;
};

/** Shared by every write that moves money; the caller owns the transaction. */
export async function insertTransaction(db: SQLiteDatabase, tx: NewTransaction): Promise<void> {
  validateTransaction(tx);
  const ts = now();
  await db.runAsync(
    `INSERT INTO transactions
       (id, kind, amount_minor, account_id, to_account_id, category_id, occurred_on, note,
        obligation_id, debt_id, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    tx.id,
    tx.kind,
    tx.amountMinor,
    tx.accountId,
    tx.toAccountId ?? null,
    tx.categoryId ?? null,
    tx.occurredOn,
    tx.note?.trim() || null,
    tx.obligationId ?? null,
    tx.debtId ?? null,
    ts,
    ts,
  );
}

export async function addTransaction(
  db: SQLiteDatabase,
  input: Omit<NewTransaction, 'id' | 'obligationId' | 'debtId'>,
): Promise<void> {
  await insertTransaction(db, { ...input, id: randomUUID() });
}

/**
 * Change an expense, income or transfer. Balances and reports are derived from
 * the records, so replacing the row's values is the whole correction: the old
 * effect disappears and the new one applies (BR07). The kind never changes.
 */
export async function updateTransaction(
  db: SQLiteDatabase,
  id: string,
  input: {
    kind: 'expense' | 'income' | 'transfer';
    amountMinor: number;
    accountId: string;
    toAccountId: string | null;
    categoryId: string | null;
    occurredOn: LocalDate;
    note: string | null;
  },
): Promise<void> {
  validateTransaction({ id, ...input });
  const result = await db.runAsync(
    `UPDATE transactions
        SET amount_minor = ?, account_id = ?, to_account_id = ?, category_id = ?, occurred_on = ?,
            note = ?, updated_at = ?, version = version + 1
      WHERE id = ? AND kind = ? AND deleted_at IS NULL`,
    input.amountMinor,
    input.accountId,
    input.toAccountId,
    input.categoryId,
    input.occurredOn,
    input.note?.trim() || null,
    now(),
    id,
    input.kind,
  );
  if (result.changes === 0) throw new Error('This entry no longer exists.');
}

/**
 * Soft-delete a transaction. If it was the payment for a bill, the bill
 * reopens in the same database transaction (BR10).
 */
export async function deleteTransaction(db: SQLiteDatabase, id: string): Promise<void> {
  const ts = now();
  await db.withTransactionAsync(async () => {
    const row = await db.getFirstAsync<{ obligation_id: string | null }>(
      'SELECT obligation_id FROM transactions WHERE id = ? AND deleted_at IS NULL',
      id,
    );
    if (!row) return;
    await db.runAsync(
      'UPDATE transactions SET deleted_at = ?, updated_at = ?, version = version + 1 WHERE id = ?',
      ts,
      ts,
      id,
    );
    if (row.obligation_id) {
      await db.runAsync(
        "UPDATE obligations SET status = 'open', updated_at = ?, version = version + 1 WHERE id = ?",
        ts,
        row.obligation_id,
      );
    }
  });
}

export async function addObligation(
  db: SQLiteDatabase,
  input: { title: string; expectedMinor: number; dueOn: LocalDate; essential: boolean },
): Promise<void> {
  assertPositiveMinor(input.expectedMinor, 'expected cost');
  const ts = now();
  await db.runAsync(
    `INSERT INTO obligations (id, title, expected_minor, due_on, essential, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    randomUUID(),
    input.title.trim(),
    input.expectedMinor,
    input.dueOn,
    input.essential ? 1 : 0,
    ts,
    ts,
  );
}

/**
 * Mark a bill paid and record the matching expense as one atomic step. The
 * unique index makes a double tap or retry fail instead of paying twice.
 */
export async function payObligation(
  db: SQLiteDatabase,
  input: {
    obligationId: string;
    amountMinor: number;
    accountId: string;
    categoryId: string | null;
    paidOn: LocalDate;
  },
): Promise<void> {
  const ts = now();
  await db.withTransactionAsync(async () => {
    const bill = await db.getFirstAsync<{ title: string; status: string }>(
      'SELECT title, status FROM obligations WHERE id = ? AND deleted_at IS NULL',
      input.obligationId,
    );
    if (!bill) throw new Error('This bill no longer exists.');
    if (bill.status !== 'open') throw new Error('This bill is already settled.');
    await insertTransaction(db, {
      id: randomUUID(),
      kind: 'expense',
      amountMinor: input.amountMinor,
      accountId: input.accountId,
      categoryId: input.categoryId,
      occurredOn: input.paidOn,
      note: bill.title,
      obligationId: input.obligationId,
    });
    await db.runAsync(
      "UPDATE obligations SET status = 'paid', updated_at = ?, version = version + 1 WHERE id = ?",
      ts,
      input.obligationId,
    );
  });
}

export async function setObligationStatus(
  db: SQLiteDatabase,
  id: string,
  status: 'open' | 'skipped',
): Promise<void> {
  await db.runAsync(
    "UPDATE obligations SET status = ?, updated_at = ?, version = version + 1 WHERE id = ? AND status <> 'paid'",
    status,
    now(),
    id,
  );
}

export async function deleteObligation(db: SQLiteDatabase, id: string): Promise<void> {
  const ts = now();
  await db.runAsync(
    "UPDATE obligations SET deleted_at = ?, updated_at = ?, version = version + 1 WHERE id = ? AND status <> 'paid'",
    ts,
    ts,
    id,
  );
}

export async function updateSettings(
  db: SQLiteDatabase,
  patch: Partial<
    Pick<
      Settings,
      | 'payday'
      | 'essentialsMinor'
      | 'bufferMinor'
      | 'timezone'
      | 'remindersEnabled'
      | 'remindDaysBefore'
      | 'appLock'
      | 'theme'
    >
  >,
): Promise<void> {
  const columns: Record<string, string> = {
    remindersEnabled: 'reminders_enabled',
    remindDaysBefore: 'remind_days_before',
    appLock: 'app_lock',
    theme: 'theme',
    payday: 'payday',
    essentialsMinor: 'essentials_minor',
    bufferMinor: 'buffer_minor',
    timezone: 'timezone',
  };
  const entries = Object.entries(patch).filter(([key]) => key in columns);
  if (entries.length === 0) return;
  const sets = entries.map(([key]) => `${columns[key]} = ?`).join(', ');
  await db.runAsync(
    `UPDATE settings SET ${sets} WHERE id = 1`,
    ...entries.map(([, value]) =>
      typeof value === 'boolean' ? (value ? 1 : 0) : (value as string | number | null),
    ),
  );
}

/** Local wipe (FR11): every record goes, and first-run setup shows again. */
export async function wipeAll(db: SQLiteDatabase): Promise<void> {
  await db.withTransactionAsync(async () => {
    await db.execAsync(
      'DELETE FROM transactions; DELETE FROM debt_items; DELETE FROM debts; DELETE FROM obligations; DELETE FROM bill_series; DELETE FROM budgets; DELETE FROM savings_goals; DELETE FROM accounts; DELETE FROM categories; DELETE FROM settings;',
    );
  });
}

// ---------- budgets and savings goals ----------

export interface Budget {
  id: string;
  categoryId: string;
  limitMinor: number;
}

export interface SavingsGoal {
  id: string;
  name: string;
  targetMinor: number;
  reservedMinor: number;
  targetDate: LocalDate | null;
  /** The day the goal was created; the savings plan measures progress from here. */
  startedOn: LocalDate;
}

export async function listBudgets(db: SQLiteDatabase): Promise<Budget[]> {
  const rows = await db.getAllAsync<{ id: string; category_id: string; limit_minor: number }>(
    'SELECT id, category_id, limit_minor FROM budgets ORDER BY created_at',
  );
  return rows.map((r) => ({ id: r.id, categoryId: r.category_id, limitMinor: r.limit_minor }));
}

/** Set, change or (with null) remove the monthly limit for a category. */
export async function setBudget(
  db: SQLiteDatabase,
  categoryId: string,
  limitMinor: number | null,
): Promise<void> {
  if (limitMinor === null) {
    await db.runAsync('DELETE FROM budgets WHERE category_id = ?', categoryId);
    return;
  }
  assertPositiveMinor(limitMinor, 'budget limit');
  const ts = now();
  await db.runAsync(
    `INSERT INTO budgets (id, category_id, limit_minor, created_at, updated_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (category_id) DO UPDATE SET limit_minor = excluded.limit_minor,
       updated_at = excluded.updated_at, version = version + 1`,
    randomUUID(),
    categoryId,
    limitMinor,
    ts,
    ts,
  );
}

export async function listGoals(db: SQLiteDatabase): Promise<SavingsGoal[]> {
  const rows = await db.getAllAsync<{
    id: string;
    name: string;
    target_minor: number;
    reserved_minor: number;
    target_date: string | null;
    created_at: string;
  }>(
    'SELECT id, name, target_minor, reserved_minor, target_date, created_at FROM savings_goals WHERE deleted_at IS NULL ORDER BY created_at',
  );
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    targetMinor: r.target_minor,
    reservedMinor: r.reserved_minor,
    targetDate: r.target_date,
    // The timestamp is UTC; its date part is close enough for a plan counted in months.
    startedOn: r.created_at.slice(0, 10),
  }));
}

export async function addGoal(
  db: SQLiteDatabase,
  input: { name: string; targetMinor: number; targetDate: LocalDate | null },
): Promise<void> {
  assertPositiveMinor(input.targetMinor, 'target');
  const ts = now();
  await db.runAsync(
    'INSERT INTO savings_goals (id, name, target_minor, target_date, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
    randomUUID(),
    input.name.trim(),
    input.targetMinor,
    input.targetDate,
    ts,
    ts,
  );
}

/**
 * Reserve more (positive) or release (negative). The WHERE clause refuses a
 * release larger than what is reserved, so the amount can never go negative.
 */
export async function adjustGoalReserve(
  db: SQLiteDatabase,
  id: string,
  deltaMinor: number,
): Promise<void> {
  const result = await db.runAsync(
    `UPDATE savings_goals SET reserved_minor = reserved_minor + ?, updated_at = ?, version = version + 1
      WHERE id = ? AND deleted_at IS NULL AND reserved_minor + ? >= 0`,
    deltaMinor,
    now(),
    id,
    deltaMinor,
  );
  if (result.changes === 0) throw new Error('You cannot release more than is reserved.');
}

/** Deleting a goal releases whatever it had reserved. */
export async function deleteGoal(db: SQLiteDatabase, id: string): Promise<void> {
  const ts = now();
  await db.runAsync(
    'UPDATE savings_goals SET deleted_at = ?, updated_at = ?, reserved_minor = 0, version = version + 1 WHERE id = ?',
    ts,
    ts,
    id,
  );
}
