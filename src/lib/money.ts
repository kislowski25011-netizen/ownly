/** Amounts are integers in the currency's minor unit (cents for EUR). Never use floats for money. */
export type Minor = number;

export const CURRENCIES = ["EUR", "CHF", "GBP", "USD", "PLN", "SEK", "DKK", "NOK", "CZK", "TRY", "JPY"] as const;

export function minorDigits(currency: string) {
  return new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;
}

/** People read amounts the way their country writes them, whatever language the app is in: "en-DE" gives "1.299,95 €". */
function notation(locale: string) {
  const { region } = new Intl.Locale(locale);
  return region ? `${new Intl.Locale(`und-${region}`).maximize().language}-${region}` : locale;
}

export function formatMoney(
  minor: Minor,
  currency: string,
  locale: string,
  options: { whole?: boolean; rounded?: boolean } = {},
) {
  const digits = minorDigits(currency);
  const fraction = options.rounded || (options.whole && minor % 10 ** digits === 0) ? 0 : digits;
  return new Intl.NumberFormat(notation(locale), {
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

/**
 * "12,345" typed in Germany is either 12,35 with one digit too many or 12.345,00 with the wrong mark. Returns both, so
 * the person can be asked. "1.299" in Germany is a normal group and clear.
 */
export function looksLikeTwoAmounts(input: string, currency: string, locale: string): [Minor, Minor] | null {
  const digits = minorDigits(currency);
  if (digits !== 2) return null;
  const mark = new Intl.NumberFormat(notation(locale)).formatToParts(1.5).find((p) => p.type === "decimal")?.value;
  const match = /^(\d{1,3})([.,])(\d{3})$/.exec(input.replace(/[\s\u00a0€$£]/g, ""));
  if (!match || match[2] !== mark) return null;
  return [Number(match[1]) * 100 + Math.round(Number(match[3]) / 10), Number(`${match[1]}${match[3]}`) * 100];
}

/** The value shown inside an input field, in the user's own notation. */
export function moneyInputValue(minor: Minor, currency: string, locale: string) {
  const digits = minorDigits(currency);
  return new Intl.NumberFormat(notation(locale), {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
    useGrouping: false,
  }).format(minor / 10 ** digits);
}
