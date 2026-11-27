import { MoneyError, assertPositiveMinor } from './money';

/** `lent`: someone owes you. `borrowed`: you owe someone. */
export type DebtDirection = 'lent' | 'borrowed';

export interface Debt {
  direction: DebtDirection;
  principalMinor: number;
  /** Principal repayments recorded so far, each positive. */
  repaymentsMinor: number[];
}

/** Outstanding principal is always derived, never stored (BR08). */
export function outstandingMinor(debt: Debt): number {
  assertPositiveMinor(debt.principalMinor, 'principal');
  const repaid = debt.repaymentsMinor.reduce((sum, r) => sum + assertPositiveMinor(r, 'repayment'), 0);
  if (repaid > debt.principalMinor) throw new MoneyError('Repayments exceed the principal');
  return debt.principalMinor - repaid;
}

/** Throws if a new repayment would overpay the debt (BR08). */
export function assertRepaymentAllowed(debt: Debt, repaymentMinor: number): void {
  assertPositiveMinor(repaymentMinor, 'repayment');
  if (repaymentMinor > outstandingMinor(debt)) {
    throw new MoneyError('A repayment cannot be more than what is still owed');
  }
}

export function isSettled(debt: Debt): boolean {
  return outstandingMinor(debt) === 0;
}
