import { type AllowanceInput, type AllowanceResult, computeAllowance } from './allowance';
import { type LocalDate, addDays, addMonths } from './dates';
import { assertPositiveMinor } from './money';

export type Recurrence = 'none' | 'weekly' | 'monthly';

export interface Scenario {
  amountMinor: number;
  /** Proposed purchase date; the first charge. */
  on: LocalDate;
  recurrence: Recurrence;
}

/** Hard cap on materialised recurring charges (BR11). */
export const MAX_SCENARIO_OCCURRENCES = 60;

export interface SimulationResult {
  baseline: AllowanceResult;
  hypothetical: AllowanceResult;
  /** Total the scenario costs inside the horizon. */
  scenarioCostMinor: number;
  /** Number of charges that fall inside the horizon. */
  occurrences: number;
}

/** Dates on which the scenario charges, from today through the horizon. */
export function scenarioDates(scenario: Scenario, today: LocalDate, horizon: LocalDate): LocalDate[] {
  const dates: LocalDate[] = [];
  let step = 0;
  let current = scenario.on;
  while (current <= horizon && dates.length < MAX_SCENARIO_OCCURRENCES) {
    if (current >= today) dates.push(current);
    if (scenario.recurrence === 'none') break;
    step += 1;
    current =
      scenario.recurrence === 'weekly' ? addDays(scenario.on, 7 * step) : addMonths(scenario.on, step);
  }
  return dates;
}

/**
 * Compare today's allowance with the allowance if the purchase went ahead.
 * Read-only by construction: it only computes, it never writes (BR12).
 */
export function simulate(input: AllowanceInput, scenario: Scenario): SimulationResult {
  assertPositiveMinor(scenario.amountMinor, 'scenario amount');
  const baseline = computeAllowance(input);
  if (baseline.status !== 'ok' || input.horizon === null) {
    return { baseline, hypothetical: baseline, scenarioCostMinor: 0, occurrences: 0 };
  }
  const dates = scenarioDates(scenario, input.today, input.horizon);
  const hypothetical = computeAllowance({
    ...input,
    obligations: [
      ...input.obligations,
      ...dates.map((dueOn) => ({
        amountMinor: scenario.amountMinor,
        dueOn,
        essential: true,
        paid: false,
      })),
    ],
  });
  return {
    baseline,
    hypothetical,
    scenarioCostMinor: scenario.amountMinor * dates.length,
    occurrences: dates.length,
  };
}
