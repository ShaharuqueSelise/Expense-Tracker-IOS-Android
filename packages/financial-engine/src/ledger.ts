import { type LocalDate, monthOf } from './dates';
import { MoneyError, assertMinor, assertPositiveMinor } from './money';

/**
 * Every movement of money. `amountMinor` is always positive; the kind decides
 * the direction (BR06). Opening balances are the one signed exception.
 */
export type TransactionKind =
  | 'income'
  | 'expense'
  | 'transfer'
  | 'opening'
  /** You lent cash: cash goes down, someone owes you. */
  | 'lend'
  /** You borrowed cash: cash goes up, you owe someone. */
  | 'borrow'
  /** Someone repaid you: cash goes up. */
  | 'repayment_in'
  /** You repaid someone: cash goes down. */
  | 'repayment_out';

export interface Transaction {
  id: string;
  kind: TransactionKind;
  amountMinor: number;
  accountId: string;
  /** Destination account, transfers only. */
  toAccountId?: string | null;
  categoryId?: string | null;
  /** Calendar date in the ledger time zone. */
  occurredOn: LocalDate;
}

export function validateTransaction(tx: Transaction): void {
  if (tx.kind === 'opening') assertMinor(tx.amountMinor, 'opening balance');
  else assertPositiveMinor(tx.amountMinor);
  if (tx.kind === 'transfer') {
    if (!tx.toAccountId) throw new MoneyError('A transfer needs a destination account');
    if (tx.toAccountId === tx.accountId) {
      throw new MoneyError('A transfer cannot go to the same account');
    }
  }
}

/** Signed change each transaction makes to account balances (BR07, BR08). */
export function balanceEffects(tx: Transaction): Array<[accountId: string, deltaMinor: number]> {
  switch (tx.kind) {
    case 'income':
    case 'borrow':
    case 'repayment_in':
    case 'opening':
      return [[tx.accountId, tx.amountMinor]];
    case 'expense':
    case 'lend':
    case 'repayment_out':
      return [[tx.accountId, -tx.amountMinor]];
    case 'transfer':
      return [
        [tx.accountId, -tx.amountMinor],
        [tx.toAccountId as string, tx.amountMinor],
      ];
  }
}

/** Balances are always recomputed from the records; nothing is stored. */
export function computeBalances(transactions: Iterable<Transaction>): Map<string, number> {
  const balances = new Map<string, number>();
  for (const tx of transactions) {
    for (const [accountId, delta] of balanceEffects(tx)) {
      balances.set(accountId, (balances.get(accountId) ?? 0) + delta);
    }
  }
  return balances;
}

export interface ReportTotals {
  incomeMinor: number;
  expenseMinor: number;
  /** Expense totals keyed by category id; uncategorised goes under "". */
  expenseByCategory: Map<string, number>;
}

/**
 * Income and expense totals for a date range, inclusive. Transfers, opening
 * balances and debt principal are deliberately left out (BR07).
 */
export function reportTotals(
  transactions: Iterable<Transaction>,
  from: LocalDate,
  to: LocalDate,
): ReportTotals {
  const totals: ReportTotals = { incomeMinor: 0, expenseMinor: 0, expenseByCategory: new Map() };
  for (const tx of transactions) {
    if (tx.occurredOn < from || tx.occurredOn > to) continue;
    if (tx.kind === 'income') totals.incomeMinor += tx.amountMinor;
    if (tx.kind === 'expense') {
      totals.expenseMinor += tx.amountMinor;
      const key = tx.categoryId ?? '';
      totals.expenseByCategory.set(key, (totals.expenseByCategory.get(key) ?? 0) + tx.amountMinor);
    }
  }
  return totals;
}

/** Expenses in one category during one local month (BR09). */
export function budgetUsage(
  transactions: Iterable<Transaction>,
  categoryId: string,
  month: string,
): number {
  let used = 0;
  for (const tx of transactions) {
    if (tx.kind === 'expense' && tx.categoryId === categoryId && monthOf(tx.occurredOn) === month) {
      used += tx.amountMinor;
    }
  }
  return used;
}
