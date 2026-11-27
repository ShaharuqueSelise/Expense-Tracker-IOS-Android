import { describe, expect, it } from 'vitest';

import {
  type AllowanceInput,
  type Transaction,
  addMonths,
  assertAllocationAllowed,
  assertRepaymentAllowed,
  budgetStatus,
  budgetUsage,
  computeAllowance,
  computeBalances,
  csvCell,
  daysInclusive,
  deadlineAfterMonths,
  formatMinor,
  minorToDecimal,
  monthsInclusive,
  monthsToReach,
  occurrenceDates,
  outstandingMinor,
  parseToMinor,
  reportTotals,
  reserveShortfallMinor,
  savingsPlan,
  scenarioDates,
  simulate,
  todayIn,
  transactionsToCsv,
  unreservedMinor,
  validateTransaction,
} from './index';

const tk = (taka: number) => taka * 100;

const baseInput: AllowanceInput = {
  today: '2026-11-27',
  horizon: '2026-12-06',
  accounts: [
    { balanceMinor: tk(8500), eligible: true },
    { balanceMinor: tk(4100), eligible: true },
    { balanceMinor: tk(2400), eligible: true },
    { balanceMinor: tk(90000), eligible: false },
  ],
  obligations: [
    { amountMinor: tk(500), dueOn: '2026-11-25', essential: true, paid: false },
    { amountMinor: tk(1000), dueOn: '2026-11-28', essential: true, paid: false },
    { amountMinor: tk(3500), dueOn: '2026-12-01', essential: true, paid: false },
    { amountMinor: tk(700), dueOn: '2026-12-01', essential: true, paid: true },
    { amountMinor: tk(900), dueOn: '2026-12-10', essential: true, paid: false },
    { amountMinor: tk(400), dueOn: '2026-11-30', essential: false, paid: false },
  ],
  essentialRemainingMinor: tk(3000),
  reservesMinor: tk(1500),
  bufferMinor: tk(500),
};

describe('Safe to Spend (BR01–BR05, AT03)', () => {
  it('matches the PRD example: 15,000 − 5,000 − 3,000 − 2,000 over 10 days = 500/day', () => {
    const r = computeAllowance(baseInput);
    expect(r.status).toBe('ok');
    if (r.status !== 'ok') return;
    expect(r.breakdown).toMatchObject({
      availableMinor: tk(15000),
      obligationsMinor: tk(5000),
      poolMinor: tk(5000),
      days: 10,
    });
    expect(r.perDayMinor).toBe(tk(500));
    expect(r.shortfallMinor).toBe(0);
  });

  it('shows zero plus a shortfall when the pool is negative', () => {
    const r = computeAllowance({ ...baseInput, bufferMinor: tk(6500) });
    expect(r).toMatchObject({ status: 'ok', perDayMinor: 0, shortfallMinor: tk(1000) });
  });

  it('is incomplete without a horizon, with a past horizon, or without essentials', () => {
    expect(computeAllowance({ ...baseInput, horizon: null })).toEqual({
      status: 'incomplete',
      reasons: ['no_horizon'],
    });
    expect(computeAllowance({ ...baseInput, horizon: '2026-11-26' })).toEqual({
      status: 'incomplete',
      reasons: ['horizon_passed'],
    });
    expect(
      computeAllowance({ ...baseInput, horizon: null, essentialRemainingMinor: null }),
    ).toEqual({ status: 'incomplete', reasons: ['no_horizon', 'no_essentials'] });
  });

  it('floors to whole minor units and uses at least one day', () => {
    const r = computeAllowance({
      ...baseInput,
      horizon: '2026-11-29',
      accounts: [{ balanceMinor: 1000, eligible: true }],
      obligations: [],
      essentialRemainingMinor: 0,
      reservesMinor: 0,
      bufferMinor: 0,
    });
    expect(r).toMatchObject({ perDayMinor: 333 });
    const sameDay = computeAllowance({ ...baseInput, horizon: '2026-11-27' });
    expect(sameDay.status === 'ok' && sameDay.breakdown.days).toBe(1);
  });
});

describe('Ledger (BR06–BR09, AT02)', () => {
  const txs: Transaction[] = [
    { id: '1', kind: 'income', amountMinor: tk(1000), accountId: 'a', occurredOn: '2026-11-10' },
    { id: '2', kind: 'expense', amountMinor: tk(100), accountId: 'a', categoryId: 'food', occurredOn: '2026-11-11' },
    { id: '3', kind: 'transfer', amountMinor: tk(200), accountId: 'a', toAccountId: 'b', occurredOn: '2026-11-12' },
  ];

  it('income 1000, expense 100, transfer 200: cash 900, reports 1000 / 100', () => {
    const balances = computeBalances(txs);
    expect(balances.get('a')).toBe(tk(700));
    expect(balances.get('b')).toBe(tk(200));
    expect([...balances.values()].reduce((s, v) => s + v, 0)).toBe(tk(900));
    const totals = reportTotals(txs, '2026-11-01', '2026-11-30');
    expect(totals.incomeMinor).toBe(tk(1000));
    expect(totals.expenseMinor).toBe(tk(100));
    expect(totals.expenseByCategory.get('food')).toBe(tk(100));
  });

  it('keeps opening balances and debt principal out of income and expense', () => {
    const more: Transaction[] = [
      ...txs,
      { id: '4', kind: 'opening', amountMinor: tk(5000), accountId: 'a', occurredOn: '2026-11-01' },
      { id: '5', kind: 'lend', amountMinor: tk(500), accountId: 'a', occurredOn: '2026-11-12' },
      { id: '6', kind: 'repayment_in', amountMinor: tk(200), accountId: 'a', occurredOn: '2026-11-20' },
    ];
    const totals = reportTotals(more, '2026-11-01', '2026-11-30');
    expect(totals.incomeMinor).toBe(tk(1000));
    expect(totals.expenseMinor).toBe(tk(100));
    expect(computeBalances(more).get('a')).toBe(tk(700 + 5000 - 500 + 200));
  });

  it('filters reports and budgets by local date', () => {
    expect(reportTotals(txs, '2026-11-11', '2026-11-11').incomeMinor).toBe(0);
    expect(budgetUsage(txs, 'food', '2026-11')).toBe(tk(100));
    expect(budgetUsage(txs, 'food', '2026-12')).toBe(0);
  });

  it('rejects bad amounts and same-account transfers', () => {
    const bad = (patch: Partial<Transaction>) => () =>
      validateTransaction({ id: 'x', kind: 'expense', amountMinor: 100, accountId: 'a', occurredOn: '2026-11-01', ...patch });
    expect(bad({ amountMinor: 0 })).toThrow();
    expect(bad({ amountMinor: 1.5 })).toThrow();
    expect(bad({ kind: 'transfer', toAccountId: 'a' })).toThrow();
    expect(bad({ kind: 'transfer', toAccountId: 'b' })).not.toThrow();
    expect(bad({ kind: 'opening', amountMinor: -500 })).not.toThrow();
  });
});

describe('Debts (BR08, AT05)', () => {
  it('lend 500, repay 200: 300 outstanding, overpayment rejected', () => {
    const debt = { direction: 'lent' as const, principalMinor: tk(500), repaymentsMinor: [tk(200)] };
    expect(outstandingMinor(debt)).toBe(tk(300));
    expect(() => assertRepaymentAllowed(debt, tk(300))).not.toThrow();
    expect(() => assertRepaymentAllowed(debt, tk(301))).toThrow();
  });
});

describe('Simulator (BR11–BR12, AT06)', () => {
  it('a one-time 2,500 purchase halves the allowance and leaves the input untouched', () => {
    const before = JSON.stringify(baseInput);
    const r = simulate(baseInput, { amountMinor: tk(2500), on: '2026-11-30', recurrence: 'none' });
    expect(r.baseline).toMatchObject({ perDayMinor: tk(500) });
    expect(r.hypothetical).toMatchObject({ perDayMinor: tk(250), shortfallMinor: 0 });
    expect(r.scenarioCostMinor).toBe(tk(2500));
    expect(JSON.stringify(baseInput)).toBe(before);
  });

  it('counts recurring charges only inside the horizon', () => {
    expect(scenarioDates({ amountMinor: 1, on: '2026-11-27', recurrence: 'weekly' }, '2026-11-27', '2026-12-06')).toEqual([
      '2026-11-27',
      '2026-12-04',
    ]);
    const r = simulate(baseInput, { amountMinor: tk(3000), on: '2026-11-27', recurrence: 'weekly' });
    expect(r.occurrences).toBe(2);
    expect(r.hypothetical).toMatchObject({ perDayMinor: 0, shortfallMinor: tk(1000) });
  });

  it('ignores a purchase dated after the horizon', () => {
    const r = simulate(baseInput, { amountMinor: tk(2500), on: '2026-12-20', recurrence: 'none' });
    expect(r.occurrences).toBe(0);
    expect(r.hypothetical).toMatchObject({ perDayMinor: tk(500) });
  });
});

describe('Reserves and budgets (BR09)', () => {
  it('allows an allocation only up to the unreserved cash', () => {
    expect(unreservedMinor(tk(15000), tk(1500))).toBe(tk(13500));
    expect(() => assertAllocationAllowed(tk(15000), tk(1500), tk(13500))).not.toThrow();
    expect(() => assertAllocationAllowed(tk(15000), tk(1500), tk(13501))).toThrow();
    expect(() => assertAllocationAllowed(tk(15000), tk(1500), 0)).toThrow();
  });

  it('shows a reserve shortfall when cash drops below what was reserved', () => {
    expect(reserveShortfallMinor(tk(15000), tk(1500))).toBe(0);
    expect(reserveShortfallMinor(tk(1000), tk(1500))).toBe(tk(500));
    expect(unreservedMinor(tk(1000), tk(1500))).toBe(0);
  });

  it('reports budget usage under and over the limit', () => {
    expect(budgetStatus(tk(6000), tk(4200))).toMatchObject({
      remainingMinor: tk(1800),
      overMinor: 0,
      ratio: 0.7,
    });
    expect(budgetStatus(tk(1500), tk(1900))).toMatchObject({
      remainingMinor: 0,
      overMinor: tk(400),
      ratio: 1,
    });
  });
});

describe('Repeating bills (BR10)', () => {
  it('lists monthly due dates inside the window', () => {
    expect(occurrenceDates('2026-11-28', 'monthly', '2026-11-27', '2027-02-10')).toEqual([
      '2026-11-28',
      '2026-12-28',
      '2027-01-28',
    ]);
  });

  it('keeps a month-end bill on the last day and returns to the 31st', () => {
    expect(occurrenceDates('2026-01-31', 'monthly', '2026-01-01', '2026-05-31')).toEqual([
      '2026-01-31',
      '2026-02-28',
      '2026-03-31',
      '2026-04-30',
      '2026-05-31',
    ]);
  });

  it('gives the same dates whether generated at once or in two passes', () => {
    const all = occurrenceDates('2026-11-06', 'weekly', '2026-11-06', '2026-12-31');
    const first = occurrenceDates('2026-11-06', 'weekly', '2026-11-06', '2026-11-30');
    const rest = occurrenceDates('2026-11-06', 'weekly', '2026-12-01', '2026-12-31');
    expect([...first, ...rest]).toEqual(all);
    expect(all).toHaveLength(8);
  });

  it('skips dates before the window, respects the cap and an empty window', () => {
    expect(occurrenceDates('2020-01-01', 'weekly', '2026-11-27', '2026-12-04')).toEqual([
      '2026-12-02',
    ]);
    expect(occurrenceDates('2026-01-01', 'weekly', '2026-01-01', '2030-01-01', 3)).toHaveLength(3);
    expect(occurrenceDates('2026-12-10', 'monthly', '2026-11-01', '2026-12-01')).toEqual([]);
  });
});

describe('Savings plan', () => {
  const phone = { targetMinor: tk(30000), targetDate: '2027-04-30', startedOn: '2026-11-27', roundToMinor: 100 };

  it('asks for one payment per calendar month, this month through the deadline month', () => {
    const plan = savingsPlan({ ...phone, reservedMinor: 0, today: '2026-11-27' });
    expect(plan).toMatchObject({ months: 6, perMonthMinor: tk(5000), thisMonthDone: false });
    expect(plan?.schedule.map((m) => m.month)).toEqual([
      '2026-11', '2026-12', '2027-01', '2027-02', '2027-03', '2027-04',
    ]);
    expect(plan?.schedule.at(-1)?.totalMinor).toBe(tk(30000));
  });

  it('reads the same early and late in a month', () => {
    const early = savingsPlan({ ...phone, startedOn: '2026-11-03', reservedMinor: 0, today: '2026-11-03' });
    const late = savingsPlan({ ...phone, reservedMinor: 0, today: '2026-11-27' });
    expect(early?.months).toBe(late?.months);
    expect(early?.perMonthMinor).toBe(late?.perMonthMinor);
  });

  it('marks this month done once its amount is reserved, and keeps the pace for the rest', () => {
    const plan = savingsPlan({ ...phone, reservedMinor: tk(5000), today: '2026-11-28' });
    expect(plan).toMatchObject({ thisMonthDone: true, months: 5, perMonthMinor: tk(5000) });
    expect(plan?.schedule[0]).toEqual({ month: '2026-12', amountMinor: tk(5000), totalMinor: tk(10000) });
    expect(plan?.schedule.at(-1)?.totalMinor).toBe(tk(30000));
  });

  it('asks again when the next month arrives', () => {
    const plan = savingsPlan({ ...phone, reservedMinor: tk(5000), today: '2026-12-02' });
    expect(plan).toMatchObject({ thisMonthDone: false, months: 5, perMonthMinor: tk(5000) });
    expect(plan?.schedule[0]?.month).toBe('2026-12');
  });

  it('spreads a missed month over the months that are left', () => {
    // Nothing saved in November or December: 30,000 over January to April.
    const plan = savingsPlan({ ...phone, reservedMinor: 0, today: '2027-01-10' });
    expect(plan).toMatchObject({ thisMonthDone: false, months: 4, perMonthMinor: tk(7500) });
  });

  it('lowers later payments for someone who saved ahead', () => {
    const plan = savingsPlan({ ...phone, reservedMinor: tk(12000), today: '2026-11-28' });
    expect(plan).toMatchObject({ thisMonthDone: true, months: 5, perMonthMinor: tk(3600) });
  });

  it('still asks in the final month until the target is met', () => {
    const plan = savingsPlan({ ...phone, reservedMinor: tk(28000), today: '2027-04-10' });
    expect(plan).toMatchObject({ thisMonthDone: false, months: 1, perMonthMinor: tk(2000) });
  });

  it('rounds up to whole currency units and lets the last month take the rest', () => {
    const plan = savingsPlan({
      targetMinor: tk(30000),
      reservedMinor: 0,
      today: '2026-11-27',
      targetDate: '2027-05-27',
      roundToMinor: 100,
    });
    expect(plan?.months).toBe(7);
    // 30,000 / 7 = 4,285.71..., rounded up to a whole taka.
    expect(plan?.perMonthMinor).toBe(tk(4286));
    expect(plan?.schedule.at(-1)).toMatchObject({ amountMinor: tk(4284), totalMinor: tk(30000) });
    expect((plan?.perWeekMinor ?? 1) % 100).toBe(0);
  });

  it('adds up exactly without rounding too', () => {
    const plan = savingsPlan({ targetMinor: 1000, reservedMinor: 0, today: '2026-11-01', targetDate: '2027-01-15' });
    expect(plan?.schedule.map((m) => m.amountMinor)).toEqual([334, 334, 332]);
  });

  it('handles a date this month, a past date and a goal already reached', () => {
    const soon = savingsPlan({ targetMinor: tk(700), reservedMinor: 0, today: '2026-11-24', targetDate: '2026-11-30' });
    expect(soon).toMatchObject({ months: 1, perMonthMinor: tk(700), perWeekMinor: tk(700), perDayMinor: tk(100) });
    expect(savingsPlan({ targetMinor: tk(700), reservedMinor: 0, today: '2026-11-24', targetDate: '2026-11-23' })).toBeNull();
    const done = savingsPlan({ targetMinor: tk(500), reservedMinor: tk(500), today: '2026-11-27', targetDate: '2027-03-01' });
    expect(done).toMatchObject({ remainingMinor: 0, perMonthMinor: 0, thisMonthDone: false });
  });

  it('turns "N months" into the last day of the Nth calendar month', () => {
    expect(deadlineAfterMonths('2026-11-27', 6)).toBe('2027-04-30');
    expect(deadlineAfterMonths('2026-11-03', 3)).toBe('2027-01-31');
    expect(deadlineAfterMonths('2026-11-27', 1)).toBe('2026-11-30');
    expect(monthsInclusive('2026-11-27', deadlineAfterMonths('2026-11-27', 12))).toBe(12);
  });

  it('works out when a fixed monthly amount reaches the goal', () => {
    expect(monthsToReach({ targetMinor: tk(20000), reservedMinor: tk(2000), perMonthMinor: tk(3000), today: '2026-11-27' })).toEqual({
      months: 6,
      finishMonth: '2027-04',
    });
  });
});

describe('CSV export (FR09, SEC09)', () => {
  it('quotes commas, quotes and line breaks', () => {
    expect(csvCell('Lunch, with tea')).toBe('"Lunch, with tea"');
    expect(csvCell('He said "ok"')).toBe('"He said ""ok"""');
    expect(csvCell('two\nlines')).toBe('"two\nlines"');
    expect(csvCell(null)).toBe('');
  });

  it('neutralises cells that a spreadsheet would run as a formula', () => {
    expect(csvCell('=SUM(A1:A9)')).toBe("'=SUM(A1:A9)");
    expect(csvCell('+880 1700')).toBe("'+880 1700");
    expect(csvCell('@home')).toBe("'@home");
    expect(csvCell('-refund, partial')).toBe('"\'-refund, partial"');
    expect(csvCell('-300.00', 'number')).toBe('-300.00');
  });

  it('writes amounts as plain decimals without float maths', () => {
    expect(minorToDecimal(50050, 'BDT')).toBe('500.50');
    expect(minorToDecimal(-30000, 'BDT')).toBe('-300.00');
    expect(minorToDecimal(5, 'BDT')).toBe('0.05');
    expect(minorToDecimal(1500, 'JPY')).toBe('1500');
  });

  it('builds a document with a header and one line per record', () => {
    const csv = transactionsToCsv(
      [
        { occurredOn: '2026-11-27', type: 'Expense', amountMinor: -30000, account: 'Cash', category: 'Food', note: '=cmd' },
        { occurredOn: '2026-11-27', type: 'Transfer', amountMinor: -20000, account: 'Cash', toAccount: 'Bank' },
      ],
      'BDT',
    );
    expect(csv).toBe(
      'Date,Type,Amount,Currency,Account,To account,Category,Note\r\n' +
        "2026-11-27,Expense,-300.00,BDT,Cash,,Food,'=cmd\r\n" +
        '2026-11-27,Transfer,-200.00,BDT,Cash,Bank,,\r\n',
    );
  });
});

describe('Money and dates', () => {
  it('formats and parses without floats', () => {
    expect(formatMinor(tk(15000), 'BDT')).toBe('৳15,000');
    expect(formatMinor(50050, 'BDT')).toBe('৳500.50');
    expect(formatMinor(-30000, 'BDT')).toBe('−৳300');
    expect(formatMinor(5, 'BDT')).toBe('৳0.05');
    expect(parseToMinor('1,250.5', 'BDT')).toBe(125050);
    expect(parseToMinor('0.29', 'BDT')).toBe(29);
    expect(parseToMinor('1.234', 'BDT')).toBeNull();
    expect(parseToMinor('abc', 'BDT')).toBeNull();
  });

  it('handles month ends and time zones', () => {
    expect(daysInclusive('2026-11-27', '2026-12-06')).toBe(10);
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2026-11-30', 3)).toBe('2027-02-28');
    expect(todayIn('Asia/Dhaka', new Date('2026-11-27T19:30:00Z'))).toBe('2026-11-28');
    expect(todayIn('America/New_York', new Date('2026-11-27T03:30:00Z'))).toBe('2026-11-26');
  });
});
