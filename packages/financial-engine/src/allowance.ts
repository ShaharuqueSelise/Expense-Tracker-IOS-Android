import { type LocalDate, daysInclusive } from './dates';
import { assertMinor } from './money';

export interface AllowanceAccount {
  balanceMinor: number;
  /** Only liquid accounts the user chose to count (BR01). */
  eligible: boolean;
}

export interface AllowanceObligation {
  amountMinor: number;
  dueOn: LocalDate;
  essential: boolean;
  paid: boolean;
}

export interface AllowanceInput {
  today: LocalDate;
  /** Last day the money must cover: the day before payday, or a chosen date. */
  horizon: LocalDate | null;
  accounts: AllowanceAccount[];
  obligations: AllowanceObligation[];
  /** Essentials still to buy before the horizon, excluding the obligations. */
  essentialRemainingMinor: number | null;
  /** Protected savings held in eligible accounts. */
  reservesMinor: number;
  bufferMinor: number;
}

export type IncompleteReason = 'no_horizon' | 'horizon_passed' | 'no_essentials';

export interface AllowanceBreakdown {
  /** A: cash in eligible accounts. */
  availableMinor: number;
  /** O: unpaid essential obligations due through the horizon, overdue included. */
  obligationsMinor: number;
  /** E */
  essentialsMinor: number;
  /** R */
  reservesMinor: number;
  /** B */
  bufferMinor: number;
  /** P = A − O − E − R − B; may be negative. */
  poolMinor: number;
  /** D: days from today through the horizon, at least 1. */
  days: number;
}

export type AllowanceResult =
  | {
      status: 'ok';
      /** floor(max(0, P) / D) */
      perDayMinor: number;
      /** max(0, −P) */
      shortfallMinor: number;
      breakdown: AllowanceBreakdown;
    }
  | { status: 'incomplete'; reasons: IncompleteReason[] };

/**
 * Safe to Spend Today (BR01–BR05). Pure: same input, same answer, and it never
 * returns an unqualified number when the setup is incomplete.
 */
export function computeAllowance(input: AllowanceInput): AllowanceResult {
  const reasons: IncompleteReason[] = [];
  if (input.horizon === null) reasons.push('no_horizon');
  else if (input.horizon < input.today) reasons.push('horizon_passed');
  if (input.essentialRemainingMinor === null) reasons.push('no_essentials');
  if (reasons.length > 0) return { status: 'incomplete', reasons };

  const horizon = input.horizon as LocalDate;
  const essentialsMinor = assertMinor(input.essentialRemainingMinor as number, 'essentials');
  const reservesMinor = assertMinor(input.reservesMinor, 'reserves');
  const bufferMinor = assertMinor(input.bufferMinor, 'buffer');

  let availableMinor = 0;
  for (const account of input.accounts) {
    if (account.eligible) availableMinor += assertMinor(account.balanceMinor, 'balance');
  }

  let obligationsMinor = 0;
  for (const o of input.obligations) {
    if (!o.paid && o.essential && o.dueOn <= horizon) {
      obligationsMinor += assertMinor(o.amountMinor, 'obligation');
    }
  }

  const poolMinor = availableMinor - obligationsMinor - essentialsMinor - reservesMinor - bufferMinor;
  const days = Math.max(1, daysInclusive(input.today, horizon));

  return {
    status: 'ok',
    perDayMinor: Math.floor(Math.max(0, poolMinor) / days),
    shortfallMinor: Math.max(0, -poolMinor),
    breakdown: {
      availableMinor,
      obligationsMinor,
      essentialsMinor,
      reservesMinor,
      bufferMinor,
      poolMinor,
      days,
    },
  };
}
