import {
  type AllowanceInput,
  type AllowanceResult,
  type BudgetStatus,
  type LocalDate,
  addDays,
  budgetStatus,
  budgetUsage,
  computeAllowance,
  computeBalances,
  formatMinor,
  monthOf,
  reserveShortfallMinor,
  todayIn,
  unreservedMinor,
} from '@lifepocket/financial-engine';
import { useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import {
  type PropsWithChildren,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { AppState } from 'react-native';

import * as debtsRepo from '@/db/debts';
import * as repo from '@/db/repo';
import { syncReminders } from '@/reminders';

export interface AccountWithBalance extends repo.Account {
  balanceMinor: number;
}

/** Everything the screens read, loaded from SQLite and derived by the engine. */
export interface Ledger {
  settings: repo.Settings;
  today: LocalDate;
  /** Last day the money must cover: the day before payday. */
  horizon: LocalDate | null;
  accounts: AccountWithBalance[];
  /** Active categories, for pickers. */
  categories: repo.Category[];
  /** Including archived ones; use these to show the name on an old entry. */
  allAccounts: AccountWithBalance[];
  allCategories: repo.Category[];
  transactions: repo.LedgerTransaction[];
  obligations: repo.Obligation[];
  /** Monthly limits with this month's usage, largest share used first. */
  budgets: BudgetWithStatus[];
  goals: repo.SavingsGoal[];
  debts: Debt[];
  debtItems: debtsRepo.DebtItem[];
  /** Outstanding principal other people owe you. */
  owedToYouMinor: number;
  /** Outstanding principal you owe other people. */
  youOweMinor: number;
  /** Cash in the accounts that count towards Safe to Spend. */
  eligibleCashMinor: number;
  /** Total held back across all goals. */
  reservedMinor: number;
  /** Eligible cash that no goal has claimed. */
  unreservedMinor: number;
  /** How far reserves exceed the cash behind them; zero when fully backed. */
  reserveShortfallMinor: number;
  allowanceInput: AllowanceInput;
  allowance: AllowanceResult;
}

export interface Debt extends debtsRepo.DebtRow {
  repayments: { id: string; amountMinor: number; occurredOn: LocalDate }[];
  repaidMinor: number;
  outstandingMinor: number;
}

export interface BudgetWithStatus extends repo.Budget, BudgetStatus {
  categoryName: string;
}

interface LedgerContextValue {
  /** `undefined` while loading, `null` before first-run setup. */
  ledger: Ledger | null | undefined;
  db: SQLiteDatabase;
  /** Run a write, then reload so every screen shows the new numbers. */
  mutate: (work: (db: SQLiteDatabase) => Promise<void>) => Promise<void>;
  money: (amountMinor: number) => string;
}

const LedgerContext = createContext<LedgerContextValue | null>(null);

async function load(db: SQLiteDatabase): Promise<Ledger | null> {
  const settings = await repo.getSettings(db);
  if (!settings?.onboarded) return null;

  const today = todayIn(settings.timezone);
  const horizon = settings.payday ? addDays(settings.payday, -1) : null;
  // Repeating bills: make sure every occurrence up to the horizon, and at least
  // five weeks ahead, exists before anything is read.
  const lookahead = addDays(today, 35);
  await repo.materializeSeries(db, horizon !== null && horizon > lookahead ? horizon : lookahead);

  const [debtRows, debtItems] = await Promise.all([debtsRepo.listDebts(db), debtsRepo.listDebtItems(db)]);
  const [accountRows, allCategories, transactions, obligations, budgetRows, goals] = await Promise.all([
    repo.listAccounts(db),
    repo.listCategories(db),
    repo.listTransactions(db),
    repo.listObligations(db),
    repo.listBudgets(db),
    repo.listGoals(db),
  ]);
  const balances = computeBalances(transactions);
  const allAccounts = accountRows.map((a) => ({ ...a, balanceMinor: balances.get(a.id) ?? 0 }));
  // Archived accounts and categories stay available for naming old entries,
  // but everything a user picks from or totals up uses the active ones.
  const withBalances = allAccounts.filter((a) => !a.archived);
  const categories = allCategories.filter((c) => !c.archived);
  const month = monthOf(today);
  const budgets = budgetRows
    .map((b) => ({
      ...b,
      ...budgetStatus(b.limitMinor, budgetUsage(transactions, b.categoryId, month)),
      categoryName: allCategories.find((c) => c.id === b.categoryId)?.name ?? 'Category',
    }))
    .sort((a, b) => b.usedMinor / b.limitMinor - a.usedMinor / a.limitMinor);
  const eligibleCashMinor = withBalances
    .filter((a) => a.eligible)
    .reduce((sum, a) => sum + a.balanceMinor, 0);
  const reservedMinor = goals.reduce((sum, g) => sum + g.reservedMinor, 0);

  // What is still owed on each debt is derived from its repayments, never stored.
  const debts: Debt[] = debtRows.map((d) => {
    const repayments = transactions
      .filter((t) => t.debtId === d.id && (t.kind === 'repayment_in' || t.kind === 'repayment_out'))
      .map((t) => ({ id: t.id, amountMinor: t.amountMinor, occurredOn: t.occurredOn }));
    const repaidMinor = repayments.reduce((sum, r) => sum + r.amountMinor, 0);
    return {
      ...d,
      repayments,
      repaidMinor,
      outstandingMinor: Math.max(0, d.principalMinor - repaidMinor),
    };
  });
  const owedToYouMinor = debts
    .filter((d) => d.direction === 'lent')
    .reduce((sum, d) => sum + d.outstandingMinor, 0);
  const youOweMinor = debts
    .filter((d) => d.direction === 'borrowed')
    .reduce((sum, d) => sum + d.outstandingMinor, 0);

  const allowanceInput: AllowanceInput = {
    today,
    horizon,
    accounts: withBalances,
    obligations: [
      ...obligations
        .filter((o) => o.status !== 'skipped')
        .map((o) => ({
          amountMinor: o.expectedMinor,
          dueOn: o.dueOn,
          essential: o.essential,
          paid: o.status === 'paid',
        })),
      // Money you must repay by a date is held back like a bill. Money owed
      // to you is never counted as cash until it arrives.
      ...debts
        .filter((d) => d.direction === 'borrowed' && d.dueOn !== null && d.outstandingMinor > 0)
        .map((d) => ({
          amountMinor: d.outstandingMinor,
          dueOn: d.dueOn as LocalDate,
          essential: true,
          paid: false,
        })),
    ],
    essentialRemainingMinor: settings.essentialsMinor,
    reservesMinor: reservedMinor,
    bufferMinor: settings.bufferMinor,
  };
  return {
    settings,
    today,
    horizon,
    accounts: withBalances,
    categories,
    allAccounts,
    allCategories,
    transactions,
    obligations,
    budgets,
    goals,
    debts,
    debtItems,
    owedToYouMinor,
    youOweMinor,
    eligibleCashMinor,
    reservedMinor,
    unreservedMinor: unreservedMinor(eligibleCashMinor, reservedMinor),
    reserveShortfallMinor: reserveShortfallMinor(eligibleCashMinor, reservedMinor),
    allowanceInput,
    allowance: computeAllowance(allowanceInput),
  };
}

export function LedgerProvider({ children }: PropsWithChildren) {
  const db = useSQLiteContext();
  const [ledger, setLedger] = useState<Ledger | null | undefined>(undefined);

  const reload = useCallback(async () => setLedger(await load(db)), [db]);

  useEffect(() => {
    void reload();
    // Recalculate on return to the app so a date rollover is picked up.
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void reload();
    });
    return () => sub.remove();
  }, [reload]);

  // Keep phone reminders in step with the bills after every change.
  useEffect(() => {
    if (!ledger) return;
    syncReminders({
      enabled: ledger.settings.remindersEnabled,
      daysBefore: ledger.settings.remindDaysBefore,
      today: ledger.today,
      bills: [
        ...ledger.obligations.map((o) => ({ dueOn: o.dueOn, open: o.status === 'open' })),
        // A repayment date, either way round, reminds like a bill does.
        ...ledger.debts
          .filter((d) => d.dueOn !== null)
          .map((d) => ({ dueOn: d.dueOn as string, open: d.outstandingMinor > 0 })),
      ],
    }).catch((error: unknown) => {
      console.warn('Could not update reminders', error instanceof Error ? error.message : error);
    });
  }, [ledger]);

  const value = useMemo<LedgerContextValue>(
    () => ({
      ledger,
      db,
      mutate: async (work) => {
        await work(db);
        await reload();
      },
      money: (amountMinor) => formatMinor(amountMinor, ledger?.settings.currency ?? 'BDT'),
    }),
    [ledger, db, reload],
  );

  return <LedgerContext.Provider value={value}>{children}</LedgerContext.Provider>;
}

export function useLedgerContext(): LedgerContextValue {
  const value = useContext(LedgerContext);
  if (!value) throw new Error('useLedgerContext must be used inside LedgerProvider');
  return value;
}

/** For screens that only exist after setup: the ledger is always present. */
export function useLedger(): Ledger & Pick<LedgerContextValue, 'mutate' | 'money'> {
  const { ledger, mutate, money } = useLedgerContext();
  if (!ledger) throw new Error('Ledger is not ready');
  return { ...ledger, mutate, money };
}
