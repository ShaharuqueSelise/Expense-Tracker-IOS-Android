/**
 * Money is always an integer count of minor units (BR06). No floating-point
 * arithmetic on amounts anywhere in the app.
 */

/** Largest amount the app accepts, well inside the JS safe-integer range. */
export const MAX_AMOUNT_MINOR = 999_999_999_999;

export class MoneyError extends Error {}

export function assertMinor(value: number, label = 'amount'): number {
  if (!Number.isSafeInteger(value)) {
    throw new MoneyError(`${label} must be a whole number of minor units`);
  }
  if (Math.abs(value) > MAX_AMOUNT_MINOR) {
    throw new MoneyError(`${label} is outside the supported range`);
  }
  return value;
}

export function assertPositiveMinor(value: number, label = 'amount'): number {
  assertMinor(value, label);
  if (value <= 0) throw new MoneyError(`${label} must be greater than zero`);
  return value;
}

/** Number of minor-unit digits for the currencies we expect; default 2. */
const EXPONENTS: Record<string, number> = { BDT: 2, USD: 2, EUR: 2, GBP: 2, INR: 2, JPY: 0, KWD: 3 };
const SYMBOLS: Record<string, string> = { BDT: '৳', USD: '$', EUR: '€', GBP: '£', INR: '₹', JPY: '¥' };

export function currencyExponent(currency: string): number {
  return EXPONENTS[currency] ?? 2;
}

/** One whole unit of a currency in minor units: 100 for taka, 1 for yen. */
export function wholeUnit(currency: string): number {
  return 10 ** currencyExponent(currency);
}

export function currencySymbol(currency: string): string {
  return SYMBOLS[currency] ?? `${currency} `;
}

/**
 * Format minor units for display, e.g. 50000 BDT -> "৳500", 50050 -> "৳500.50".
 * Trailing zero decimals are dropped; the sign uses a true minus.
 */
export function formatMinor(amountMinor: number, currency: string): string {
  assertMinor(amountMinor);
  const exp = currencyExponent(currency);
  const negative = amountMinor < 0;
  const digits = Math.abs(amountMinor).toString().padStart(exp + 1, '0');
  const whole = exp === 0 ? digits : digits.slice(0, -exp);
  const frac = exp === 0 ? '' : digits.slice(-exp);
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const tail = frac && /[1-9]/.test(frac) ? `.${frac}` : '';
  return `${negative ? '−' : ''}${currencySymbol(currency)}${grouped}${tail}`;
}

/**
 * Parse what a user typed ("1,250.5") into minor units, or null when it is not
 * a valid amount. Works on strings only, so no float rounding is involved.
 */
export function parseToMinor(input: string, currency: string): number | null {
  const exp = currencyExponent(currency);
  const cleaned = input.replace(/[,\s]/g, '');
  if (!/^\d+(\.\d*)?$/.test(cleaned)) return null;
  const [whole = '0', frac = ''] = cleaned.split('.');
  if (frac.length > exp) return null;
  const minor = Number(whole + frac.padEnd(exp, '0'));
  if (!Number.isSafeInteger(minor) || minor > MAX_AMOUNT_MINOR) return null;
  return minor;
}
