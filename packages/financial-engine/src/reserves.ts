import { MoneyError, assertMinor, assertPositiveMinor } from './money';

/**
 * Savings reserves never move cash (BR09). They are a promise to yourself:
 * the money stays in your accounts but is held back from Safe to Spend.
 */

/** Cash in eligible accounts that no goal has claimed yet. */
export function unreservedMinor(availableMinor: number, reservedMinor: number): number {
  return Math.max(0, assertMinor(availableMinor) - assertMinor(reservedMinor));
}

/**
 * How far the reserves exceed the cash that backs them. Happens when money is
 * spent after it was reserved; it must be shown, never hidden.
 */
export function reserveShortfallMinor(availableMinor: number, reservedMinor: number): number {
  return Math.max(0, assertMinor(reservedMinor) - assertMinor(availableMinor));
}

/** A new allocation cannot exceed the cash that is still unreserved. */
export function assertAllocationAllowed(
  availableMinor: number,
  reservedMinor: number,
  allocationMinor: number,
): void {
  assertPositiveMinor(allocationMinor, 'allocation');
  if (allocationMinor > unreservedMinor(availableMinor, reservedMinor)) {
    throw new MoneyError('You cannot reserve more than the cash that is still free');
  }
}

export interface BudgetStatus {
  usedMinor: number;
  limitMinor: number;
  /** Money left under the limit; zero once over. */
  remainingMinor: number;
  /** Amount spent beyond the limit; zero while under. */
  overMinor: number;
  /** Share of the limit used, capped at 1 for drawing a bar. */
  ratio: number;
}

export function budgetStatus(limitMinor: number, usedMinor: number): BudgetStatus {
  assertPositiveMinor(limitMinor, 'budget limit');
  assertMinor(usedMinor, 'usage');
  return {
    usedMinor,
    limitMinor,
    remainingMinor: Math.max(0, limitMinor - usedMinor),
    overMinor: Math.max(0, usedMinor - limitMinor),
    ratio: Math.min(1, usedMinor / limitMinor),
  };
}
