import { currencyExponent } from './money';

/**
 * One CSV cell. Two things are handled here:
 *  - quoting, so commas, quotes and line breaks inside a value stay in one cell;
 *  - spreadsheet formulas: a cell starting with = + - @ (or a tab / carriage
 *    return) can run as a formula when the file is opened in a spreadsheet, so
 *    text cells get a leading apostrophe to force them to plain text (SEC09).
 */
export function csvCell(value: string | number | null | undefined, kind: 'text' | 'number' = 'text'): string {
  if (value === null || value === undefined) return '';
  let text = String(value);
  if (kind === 'text' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function csvRow(cells: string[]): string {
  return cells.join(',');
}

/**
 * Minor units as a plain decimal for spreadsheets: 50050 -> "500.50",
 * -30000 -> "-300.00". Built from digits, never from float division.
 */
export function minorToDecimal(amountMinor: number, currency: string): string {
  const exp = currencyExponent(currency);
  const digits = Math.abs(amountMinor).toString().padStart(exp + 1, '0');
  const sign = amountMinor < 0 ? '-' : '';
  return exp === 0 ? `${sign}${digits}` : `${sign}${digits.slice(0, -exp)}.${digits.slice(-exp)}`;
}

export interface CsvTransaction {
  occurredOn: string;
  type: string;
  /** Signed effect on your cash: negative for money out. */
  amountMinor: number;
  account: string;
  toAccount?: string | null;
  category?: string | null;
  note?: string | null;
}

/**
 * A full CSV document, CRLF line endings as spreadsheets expect. Amounts are
 * emitted as numbers so they can be summed; every other cell is treated as text.
 */
export function transactionsToCsv(rows: CsvTransaction[], currency: string): string {
  const header = csvRow(['Date', 'Type', 'Amount', 'Currency', 'Account', 'To account', 'Category', 'Note']);
  const lines = rows.map((r) =>
    csvRow([
      csvCell(r.occurredOn),
      csvCell(r.type),
      csvCell(minorToDecimal(r.amountMinor, currency), 'number'),
      csvCell(currency),
      csvCell(r.account),
      csvCell(r.toAccount),
      csvCell(r.category),
      csvCell(r.note),
    ]),
  );
  return [header, ...lines].join('\r\n') + '\r\n';
}
