import type { SQLiteDatabase } from 'expo-sqlite';

import { unlockDatabase } from './encryption';

export const DATABASE_NAME = 'lifepocket.db';
const SCHEMA_VERSION = 6;

/**
 * Runs once before any screen renders. Schema changes and the version bump
 * share one transaction, so a failed migration rolls back completely.
 */
export async function migrate(db: SQLiteDatabase): Promise<void> {
  // The key must be applied before anything reads from the file.
  await unlockDatabase(db);
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const current = row?.user_version ?? 0;
  if (current > SCHEMA_VERSION) {
    throw new Error('This data was created by a newer version of LifePocket.');
  }
  if (current === SCHEMA_VERSION) return;

  await db.withTransactionAsync(async () => {
    if (current < 1) await db.execAsync(V1);
    if (current < 2) await db.execAsync(V2);
    if (current < 3) await db.execAsync(V3);
    if (current < 4) await db.execAsync(V4);
    if (current < 5) await db.execAsync(V5);
    if (current < 6) await db.execAsync(V6);
    await db.execAsync(`PRAGMA user_version = ${SCHEMA_VERSION}`);
  });
}

/**
 * Amounts are INTEGER minor units, dates are local "YYYY-MM-DD" text and
 * timestamps are UTC ISO text. `version` and `deleted_at` are here from the
 * start so cloud sync can be added without rewriting the tables.
 */
const V1 = `
CREATE TABLE settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  currency TEXT NOT NULL,
  timezone TEXT NOT NULL,
  payday TEXT,
  essentials_minor INTEGER CHECK (essentials_minor IS NULL OR essentials_minor >= 0),
  buffer_minor INTEGER NOT NULL DEFAULT 0 CHECK (buffer_minor >= 0),
  reserve_minor INTEGER NOT NULL DEFAULT 0 CHECK (reserve_minor >= 0),
  onboarded INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE accounts (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('cash', 'bank', 'mobile_wallet')),
  eligible INTEGER NOT NULL DEFAULT 1,
  version INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  archived_at TEXT
);

CREATE TABLE categories (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('expense', 'income')),
  essential INTEGER NOT NULL DEFAULT 0,
  sort INTEGER NOT NULL DEFAULT 0,
  archived_at TEXT
);

CREATE TABLE obligations (
  id TEXT PRIMARY KEY NOT NULL,
  title TEXT NOT NULL,
  expected_minor INTEGER NOT NULL CHECK (expected_minor > 0 AND expected_minor <= 999999999999),
  due_on TEXT NOT NULL,
  essential INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'paid', 'skipped')),
  version INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE TABLE transactions (
  id TEXT PRIMARY KEY NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN
    ('income', 'expense', 'transfer', 'opening', 'lend', 'borrow', 'repayment_in', 'repayment_out')),
  amount_minor INTEGER NOT NULL CHECK (
    amount_minor BETWEEN -999999999999 AND 999999999999
    AND (kind = 'opening' OR amount_minor > 0)
  ),
  account_id TEXT NOT NULL REFERENCES accounts (id),
  to_account_id TEXT REFERENCES accounts (id),
  category_id TEXT REFERENCES categories (id),
  occurred_on TEXT NOT NULL,
  note TEXT,
  obligation_id TEXT REFERENCES obligations (id),
  version INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  CHECK ((kind = 'transfer') = (to_account_id IS NOT NULL)),
  CHECK (to_account_id IS NULL OR to_account_id <> account_id)
);

-- A bill can be paid by at most one live expense (BR10).
CREATE UNIQUE INDEX transactions_obligation_once
  ON transactions (obligation_id) WHERE obligation_id IS NOT NULL AND deleted_at IS NULL;
CREATE INDEX transactions_by_date ON transactions (occurred_on);
CREATE INDEX obligations_by_due ON obligations (due_on);
`;

/**
 * Budgets and savings goals. A budget is one monthly limit per category that
 * applies to every month. The old single "protected savings" setting becomes a
 * goal so nobody loses the amount they had held back.
 */
const V2 = `
CREATE TABLE budgets (
  id TEXT PRIMARY KEY NOT NULL,
  category_id TEXT NOT NULL UNIQUE REFERENCES categories (id),
  limit_minor INTEGER NOT NULL CHECK (limit_minor > 0 AND limit_minor <= 999999999999),
  version INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE savings_goals (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  target_minor INTEGER NOT NULL CHECK (target_minor > 0 AND target_minor <= 999999999999),
  reserved_minor INTEGER NOT NULL DEFAULT 0
    CHECK (reserved_minor >= 0 AND reserved_minor <= 999999999999),
  target_date TEXT,
  version INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

INSERT INTO savings_goals (id, name, target_minor, reserved_minor, created_at, updated_at)
SELECT
  lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2)
    || '-a' || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6))),
  'Savings', reserve_minor, reserve_minor,
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
FROM settings WHERE reserve_minor > 0;

UPDATE settings SET reserve_minor = 0;
`;

/**
 * Repeating bills and reminder settings. A series is the rule ("Internet,
 * monthly from 28 Nov"); each due date becomes its own row in `obligations`.
 * The unique index is the occurrence's identity (series + date), so generating
 * the same date twice is a no-op, and a deleted occurrence is not recreated.
 */
const V3 = `
CREATE TABLE bill_series (
  id TEXT PRIMARY KEY NOT NULL,
  title TEXT NOT NULL,
  expected_minor INTEGER NOT NULL CHECK (expected_minor > 0 AND expected_minor <= 999999999999),
  essential INTEGER NOT NULL DEFAULT 1,
  recurrence TEXT NOT NULL CHECK (recurrence IN ('weekly', 'monthly')),
  start_on TEXT NOT NULL,
  ended_on TEXT,
  version INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

ALTER TABLE obligations ADD COLUMN series_id TEXT REFERENCES bill_series (id);
CREATE UNIQUE INDEX obligations_series_once
  ON obligations (series_id, due_on) WHERE series_id IS NOT NULL;

ALTER TABLE settings ADD COLUMN reminders_enabled INTEGER NOT NULL DEFAULT 0;
ALTER TABLE settings ADD COLUMN remind_days_before INTEGER NOT NULL DEFAULT 1
  CHECK (remind_days_before BETWEEN 0 AND 7);
`;

/**
 * Borrow and lend. A debt is the agreement; the money that moves is ordinary
 * rows in `transactions` (lend, borrow, repayment_in, repayment_out) pointing
 * back at it, so what is still owed is always worked out from the records.
 * Lent or borrowed objects have no money effect and live in their own table.
 */
const V4 = `
CREATE TABLE debts (
  id TEXT PRIMARY KEY NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('lent', 'borrowed')),
  contact_label TEXT NOT NULL,
  principal_minor INTEGER NOT NULL CHECK (principal_minor > 0 AND principal_minor <= 999999999999),
  started_on TEXT NOT NULL,
  due_on TEXT,
  version INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

ALTER TABLE transactions ADD COLUMN debt_id TEXT REFERENCES debts (id);
CREATE INDEX transactions_by_debt ON transactions (debt_id) WHERE debt_id IS NOT NULL;

CREATE TABLE debt_items (
  id TEXT PRIMARY KEY NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('lent', 'borrowed')),
  contact_label TEXT NOT NULL,
  item_name TEXT NOT NULL,
  started_on TEXT NOT NULL,
  due_on TEXT,
  status TEXT NOT NULL DEFAULT 'out' CHECK (status IN ('out', 'returned')),
  version INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
`;

/** App lock preference. The lock itself is the phone's own fingerprint, face or PIN check. */
const V5 = `
ALTER TABLE settings ADD COLUMN app_lock INTEGER NOT NULL DEFAULT 0;
`;

/** Appearance: dark by default, with a light "Day" option. */
const V6 = `
ALTER TABLE settings ADD COLUMN theme TEXT NOT NULL DEFAULT 'dark' CHECK (theme IN ('dark', 'light'));
`;
