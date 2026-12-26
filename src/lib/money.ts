/** Amounts are integers in the currency's minor unit (cents for EUR). Never use floats for money. */
export type Minor = number;

export const CURRENCIES = ["EUR", "CHF", "GBP", "USD", "PLN", "SEK", "DKK", "NOK", "CZK", "TRY", "JPY"] as const;

export function minorDigits(currency: string) {
  return new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;
}

export function formatMoney(
  minor: Minor,
  currency: string,
  locale = "de-DE",
  options: { whole?: boolean; rounded?: boolean } = {},
) {
  const digits = minorDigits(currency);
  const fraction = options.rounded || (options.whole && minor % 10 ** digits === 0) ? 0 : digits;
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: fraction,
    maximumFractionDigits: fraction,
  }).format(minor / 10 ** digits);
}

/** "1.299,95", "1,299.95", "1299.95" and "1299" all parse. Returns null when the text is not a clear amount. */
export function parseMoney(input: string, currency: string): Minor | null {
  const digits = minorDigits(currency);
  const text = input.replace(/[\s\u00a0'€$£]/g, "");
  if (!/^\d[\d.,]*$/.test(text)) return null;

  const lastSeparator = Math.max(text.lastIndexOf(","), text.lastIndexOf("."));
  let whole = text;
  let fraction = "";
  if (lastSeparator >= 0) {
    const tail = text.slice(lastSeparator + 1);
    const mark = text[lastSeparator];
    const occurrences = text.split(mark).length - 1;
    // Three digits after a single kind of separator is a thousands group ("1.299"), not a fraction.
    const isGroup = tail.length === 3 && (occurrences > 1 || !text.includes(mark === "," ? "." : ","));
    if (!isGroup) {
      if (occurrences > 1) return null;
      whole = text.slice(0, lastSeparator);
      fraction = tail;
    }
  }
  if (!/^(\d+|\d{1,3}([.,]\d{3})+)$/.test(whole) || fraction.length > digits) return null;
  const value = Number(whole.replace(/[.,]/g, "")) * 10 ** digits + Number(fraction.padEnd(digits, "0") || 0);
  return Number.isSafeInteger(value) && value <= 100_000_000_000 ? value : null;
}

/** The value shown inside an input field, in the user's own notation. */
export function moneyInputValue(minor: Minor, currency: string, locale = "de-DE") {
  const digits = minorDigits(currency);
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
    useGrouping: false,
  }).format(minor / 10 ** digits);
}
