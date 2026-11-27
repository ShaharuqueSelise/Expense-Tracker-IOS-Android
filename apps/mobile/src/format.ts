import { type LocalDate, daysBetween, isLocalDate } from '@lifepocket/financial-engine';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const DAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function parts(date: LocalDate) {
  const d = new Date(`${date}T00:00:00Z`);
  return { dow: d.getUTCDay(), day: d.getUTCDate(), month: d.getUTCMonth(), year: d.getUTCFullYear() };
}

/** "Fri 27 Nov" */
export function shortDate(date: LocalDate): string {
  const p = parts(date);
  return `${DAYS[p.dow]} ${p.day} ${MONTHS[p.month]}`;
}

/** "Friday, 27 November" */
export function longDate(date: LocalDate): string {
  const p = parts(date);
  return `${DAYS_LONG[p.dow]}, ${p.day} ${MONTHS_LONG[p.month]}`;
}

/** "November 2026" from "2026-11" */
export function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return `${MONTHS_LONG[(m ?? 1) - 1]} ${y}`;
}

/** "Today", "Yesterday", "Tomorrow", otherwise a short date. */
export function relativeDate(date: LocalDate, today: LocalDate): string {
  const diff = daysBetween(today, date);
  if (diff === 0) return 'Today';
  if (diff === -1) return 'Yesterday';
  if (diff === 1) return 'Tomorrow';
  return shortDate(date);
}

/** Label for a bill's due date, and whether it is overdue. */
export function dueLabel(dueOn: LocalDate, today: LocalDate): { text: string; overdue: boolean } {
  const diff = daysBetween(today, dueOn);
  if (diff < 0) return { text: `Overdue since ${shortDate(dueOn)}`, overdue: true };
  if (diff === 0) return { text: 'Due today', overdue: false };
  if (diff === 1) return { text: `Due tomorrow, ${shortDate(dueOn)}`, overdue: false };
  return { text: `Due ${shortDate(dueOn)}`, overdue: false };
}

/** Validation message for a typed date, or null when it is fine. */
export function dateError(value: string): string | null {
  return isLocalDate(value) ? null : 'Use the format YYYY-MM-DD, for example 2026-12-07';
}
