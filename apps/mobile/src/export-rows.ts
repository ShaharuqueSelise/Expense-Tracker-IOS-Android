import { type CsvTransaction, type LocalDate, transactionsToCsv } from '@lifepocket/financial-engine';

import type { Account, Category, LedgerTransaction } from '@/db/repo';

const TYPE_LABEL: Record<LedgerTransaction['kind'], string> = {
  income: 'Income',
  expense: 'Expense',
  transfer: 'Transfer',
  opening: 'Opening balance',
  lend: 'Lent',
  borrow: 'Borrowed',
  repayment_in: 'Repayment received',
  repayment_out: 'Repayment made',
};

/** Kinds that take money out of the account they are recorded against. */
const MONEY_OUT = new Set<LedgerTransaction['kind']>(['expense', 'transfer', 'lend', 'repayment_out']);

/**
 * CSV of every record dated `from`..`to` inclusive, oldest first. Each row
 * carries its type, so a spreadsheet can tell real spending from transfers,
 * loans and opening balances (FR09).
 */
export function buildCsv(input: {
  transactions: LedgerTransaction[];
  accounts: Account[];
  categories: Category[];
  currency: string;
  from: LocalDate;
  to: LocalDate;
}): { csv: string; count: number } {
  const name = (list: { id: string; name: string }[], id?: string | null) =>
    list.find((x) => x.id === id)?.name ?? '';
  const rows: CsvTransaction[] = input.transactions
    .filter((t) => t.occurredOn >= input.from && t.occurredOn <= input.to)
    .sort((a, b) => a.occurredOn.localeCompare(b.occurredOn) || a.createdAt.localeCompare(b.createdAt))
    .map((t) => ({
      occurredOn: t.occurredOn,
      type: TYPE_LABEL[t.kind],
      amountMinor: MONEY_OUT.has(t.kind) ? -t.amountMinor : t.amountMinor,
      account: name(input.accounts, t.accountId),
      toAccount: t.kind === 'transfer' ? name(input.accounts, t.toAccountId) : null,
      category: name(input.categories, t.categoryId) || null,
      note: t.note,
    }));
  return { csv: transactionsToCsv(rows, input.currency), count: rows.length };
}
