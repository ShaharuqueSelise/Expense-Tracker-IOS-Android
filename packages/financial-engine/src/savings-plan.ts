import { type LocalDate, addDays, addMonths, daysInclusive, monthOf } from './dates';
import { assertMinor, assertPositiveMinor } from './money';

/**
 * Turns "I need this much by that date" into "put this much aside each month".
 *
 * One payment is assumed per calendar month, from the current month through
 * the month of the target date. Counting by calendar month keeps the plan
 * steady: it reads the same on the 3rd and the 27th.
 *
 * The plan also knows when the current month is already covered. Without
 * that, putting aside this month's amount would simply shrink every payment a
 * little and ask for this month again.
 */

export interface PlanMonth {
  /** "YYYY-MM" */
  month: string;
  /** What to put aside in this month. */
  amountMinor: number;
  /** Total reserved once this month is done, counting what is already there. */
  totalMinor: number;
}

export interface SavingsPlan {
  /** Still to save: target minus what is already reserved. Zero when reached. */
  remainingMinor: number;
  /** Payments still to make. */
  months: number;
  perMonthMinor: number;
  perWeekMinor: number;
  perDayMinor: number;
  /**
   * True when enough is already reserved for the current month, so the next
   * payment falls next month and `schedule` starts there.
   */
  thisMonthDone: boolean;
  /** One line per remaining payment. The amounts add up to exactly `remainingMinor`. */
  schedule: PlanMonth[];
}

/** A month as a single number, so months can be subtracted. */
function monthIndex(date: LocalDate): number {
  const [y, m] = date.split('-').map(Number) as [number, number];
  return y * 12 + (m - 1);
}

/** Calendar months from `from` through `to`, counting both ends; at least 1. */
export function monthsInclusive(from: LocalDate, to: LocalDate): number {
  return Math.max(1, monthIndex(to) - monthIndex(from) + 1);
}

/**
 * The deadline for "N months": the last day of the Nth calendar month,
 * counting the current month as the first. From any day in November, three
 * months means November, December and January, so 31 January.
 */
export function deadlineAfterMonths(today: LocalDate, months: number): LocalDate {
  return addDays(addMonths(`${monthOf(today)}-01`, Math.max(1, months)), -1);
}

/** Round up to a multiple of `unit`, so amounts are whole taka rather than odd paisa. */
function roundUp(valueMinor: number, unit: number): number {
  return Math.ceil(valueMinor / unit) * unit;
}

/**
 * The plan for reaching a goal by a date, or null when the date has passed.
 *
 * `roundToMinor` is the smallest step an amount may take: pass 100 to plan in
 * whole taka. Amounts are rounded up to that step and the final month takes
 * whatever is left, so nothing is over- or under-collected.
 *
 * `startedOn` is when the goal was created. With it, the plan can tell whether
 * the saver is up to date: the original pace is target / months from start to
 * deadline, and being at or above that pace for the current month means this
 * month is done.
 */
export function savingsPlan(input: {
  targetMinor: number;
  reservedMinor: number;
  today: LocalDate;
  targetDate: LocalDate;
  startedOn?: LocalDate | null;
  roundToMinor?: number;
}): SavingsPlan | null {
  assertPositiveMinor(input.targetMinor, 'target');
  assertMinor(input.reservedMinor, 'reserved');
  if (input.targetDate < input.today) return null;

  const unit = Math.max(1, input.roundToMinor ?? 1);
  const remainingMinor = Math.max(0, input.targetMinor - input.reservedMinor);
  let months = monthsInclusive(input.today, input.targetDate);

  let thisMonthDone = false;
  if (input.startedOn && input.startedOn <= input.today && remainingMinor > 0 && months > 1) {
    const totalMonths = monthsInclusive(input.startedOn, input.targetDate);
    const monthsSoFar = monthIndex(input.today) - monthIndex(input.startedOn) + 1;
    const originalPace = roundUp(input.targetMinor / totalMonths, unit);
    const expectedByNow = Math.min(input.targetMinor, originalPace * monthsSoFar);
    if (input.reservedMinor >= expectedByNow) {
      thisMonthDone = true;
      months -= 1;
    }
  }

  const days = Math.max(1, daysInclusive(input.today, input.targetDate));
  const weeks = Math.max(1, Math.ceil(days / 7));
  const perMonthMinor = roundUp(remainingMinor / months, unit);

  const schedule: PlanMonth[] = [];
  let left = remainingMinor;
  let total = input.reservedMinor;
  const firstMonth = addMonths(`${monthOf(input.today)}-01`, thisMonthDone ? 1 : 0);
  for (let i = 0; i < months; i += 1) {
    const amountMinor = i === months - 1 ? left : Math.min(left, perMonthMinor);
    left -= amountMinor;
    total += amountMinor;
    schedule.push({ month: monthOf(addMonths(firstMonth, i)), amountMinor, totalMinor: total });
  }

  return {
    remainingMinor,
    months,
    perMonthMinor,
    perWeekMinor: roundUp(remainingMinor / weeks, unit),
    perDayMinor: roundUp(remainingMinor / days, unit),
    thisMonthDone,
    schedule,
  };
}

/**
 * The other way round: saving a fixed amount each month, when is the goal
 * reached? Returns the number of months and the "YYYY-MM" of the last one,
 * counting the current month as the first.
 */
export function monthsToReach(input: {
  targetMinor: number;
  reservedMinor: number;
  perMonthMinor: number;
  today: LocalDate;
}): { months: number; finishMonth: string } {
  assertPositiveMinor(input.perMonthMinor, 'monthly amount');
  const remaining = Math.max(0, input.targetMinor - input.reservedMinor);
  const months = Math.max(1, Math.ceil(remaining / input.perMonthMinor));
  return { months, finishMonth: monthOf(addMonths(`${monthOf(input.today)}-01`, months - 1)) };
}
