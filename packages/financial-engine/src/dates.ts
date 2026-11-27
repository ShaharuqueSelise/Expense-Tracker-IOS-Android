/** A calendar date in the ledger's time zone, as "YYYY-MM-DD". */
export type LocalDate = string;

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isLocalDate(value: string): value is LocalDate {
  const m = ISO.exec(value);
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.toISOString().slice(0, 10) === value;
}

function toUtcDay(date: LocalDate): number {
  if (!isLocalDate(date)) throw new Error(`Invalid local date: ${date}`);
  return Date.parse(`${date}T00:00:00Z`) / 86_400_000;
}

/** Whole calendar days from `from` to `to`; negative when `to` is earlier. */
export function daysBetween(from: LocalDate, to: LocalDate): number {
  return toUtcDay(to) - toUtcDay(from);
}

/** Calendar days from `from` through `to`, counting both ends. */
export function daysInclusive(from: LocalDate, to: LocalDate): number {
  return daysBetween(from, to) + 1;
}

export function addDays(date: LocalDate, days: number): LocalDate {
  return new Date((toUtcDay(date) + days) * 86_400_000).toISOString().slice(0, 10);
}

/** Same day next month, clamped to the month's last day (31 Jan -> 28/29 Feb). */
export function addMonths(date: LocalDate, months: number): LocalDate {
  if (!isLocalDate(date)) throw new Error(`Invalid local date: ${date}`);
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const first = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(d, lastDay));
  return first.toISOString().slice(0, 10);
}

/** "YYYY-MM" of a local date, used for monthly budgets and reports. */
export function monthOf(date: LocalDate): string {
  return date.slice(0, 7);
}

/** Today's calendar date in an IANA time zone. */
export function todayIn(timeZone: string, now: Date = new Date()): LocalDate {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}
