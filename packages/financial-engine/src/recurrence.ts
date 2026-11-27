import { type LocalDate, addDays, addMonths, isLocalDate } from './dates';

/** How often a bill series repeats. */
export type SeriesRecurrence = 'weekly' | 'monthly';

/** Upper bound on occurrences produced in one call, as a safety net. */
export const MAX_OCCURRENCES_PER_CALL = 60;

/**
 * Due dates of a repeating bill between `from` and `through`, both inclusive.
 *
 * Every date is computed from the series start, never from the previous
 * occurrence, so a bill that starts on the 31st falls on the last day of
 * shorter months and returns to the 31st afterwards. That also makes each
 * occurrence's identity (series + date) stable no matter when it is generated
 * (BR10).
 */
export function occurrenceDates(
  start: LocalDate,
  recurrence: SeriesRecurrence,
  from: LocalDate,
  through: LocalDate,
  cap: number = MAX_OCCURRENCES_PER_CALL,
): LocalDate[] {
  if (!isLocalDate(start) || !isLocalDate(from) || !isLocalDate(through)) {
    throw new Error('Invalid date for a repeating bill');
  }
  const dates: LocalDate[] = [];
  // Hard stop on iterations so a start date far in the past cannot loop for long.
  for (let step = 0; step < 5000 && dates.length < cap; step += 1) {
    const date = recurrence === 'weekly' ? addDays(start, 7 * step) : addMonths(start, step);
    if (date > through) break;
    if (date >= from) dates.push(date);
  }
  return dates;
}
