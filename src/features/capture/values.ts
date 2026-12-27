import { isIsoDate, type IsoDate } from "@/lib/dates";
import { CURRENCIES, minorDigits, parseMoney, type Minor } from "@/lib/money";

const MONTHS: Record<string, number> = {};
[
  "januar jan jän jänner january",
  "februar feb feber february",
  "märz mär mrz maerz march mar",
  "april apr",
  "mai may",
  "juni jun june",
  "juli jul july",
  "august aug",
  "september sep sept",
  "oktober okt october oct",
  "november nov",
  "dezember dez december dec",
].forEach((names, i) => names.split(" ").forEach((name) => (MONTHS[name] = i + 1)));

export type ReadDate = { at: number; date: IsoDate | null };

const iso = (year: string, month: number, day: string) =>
  `${year.length === 2 ? `20${year}` : year}-${String(month).padStart(2, "0")}-${day.padStart(2, "0")}`;

/**
 * Every date in a line with its position. `date` is null when the text can mean two days ("03/04/2026") or none.
 * Dots are day first everywhere we read them. Slashes and dashes differ between countries.
 */
export function readDates(line: string): ReadDate[] {
  const found: ReadDate[] = [];
  const add = (at: number, date: string | null) => found.push({ at, date: date && isIsoDate(date) ? date : null });

  for (const m of line.matchAll(/(?<![\d.])(\d{4})-(\d{2})-(\d{2})(?!\d)/g)) add(m.index, `${m[1]}-${m[2]}-${m[3]}`);
  for (const m of line.matchAll(/(?<![\d.,])(\d{1,2})\.\s?(\d{1,2})\.\s?(\d{4}|\d{2})(?![\d.,]\d|\d)/g))
    add(m.index, iso(m[3]!, Number(m[2]), m[1]!));
  for (const m of line.matchAll(/(?<![\d/-])(\d{1,2})([/-])(\d{1,2})\2(\d{4})(?![\d/-])/g)) {
    const [a, b] = [Number(m[1]), Number(m[3])];
    if (a > 12) add(m.index, iso(m[4]!, b, m[1]!));
    else if (b > 12) add(m.index, iso(m[4]!, a, m[3]!));
    else add(m.index, a === b ? iso(m[4]!, a, m[1]!) : null);
  }
  for (const m of line.matchAll(/(?<!\d)(\d{1,2})(?:\.|st|nd|rd|th)?\s+(\p{L}{3,9})\.?,?\s+(\d{4})(?!\d)/gu)) {
    const month = MONTHS[m[2]!.toLowerCase()];
    if (month) add(m.index, iso(m[3]!, month, m[1]!));
  }
  for (const m of line.matchAll(/(?<!\p{L})(\p{L}{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})(?!\d)/gu)) {
    const month = MONTHS[m[1]!.toLowerCase()];
    // "27 Dec 2026" was read above. "Dec 27, 2026" starts with the month.
    if (month) add(m.index, iso(m[3]!, month, m[2]!));
  }
  return found.sort((a, b) => a.at - b.at);
}

const SYMBOLS: Record<string, string> = { "€": "EUR", "£": "GBP", $: "USD", zł: "PLN", Kč: "CZK" };
const CODES = CURRENCIES.join("|");
const MARK = `(?:${CODES}|Euro|€|£|\\$|zł|Kč)`;
const AMOUNT = new RegExp(
  // A currency before or after, digits with or without groups, and either two decimals or the German ",-".
  `(${MARK})?\\s?([-–−])?\\s?(\\d{1,3}(?:[.,']\\d{3})+|\\d+)(?:([.,])(\\d{2}|[-–—]{1,2})(?!\\d))?\\s?(${MARK}(?!\\p{L}))?`,
  "gu",
);

export type ReadAmount = {
  at: number;
  end: number;
  minor: Minor;
  negative: boolean;
  /** Null when the text does not say it next to the number. */
  currency: string | null;
  /** "1 299,00" is one amount or the end of another number. Nobody can tell from the line alone. */
  unsure: boolean;
};

const code = (mark: string | undefined) =>
  mark ? (mark === "Euro" ? "EUR" : (SYMBOLS[mark] ?? (mark as string))) : null;

/** Every amount in a line, exact in the smallest unit. Plain numbers without decimals count only with a currency. */
export function readAmounts(line: string, fallbackCurrency: string): ReadAmount[] {
  const found: ReadAmount[] = [];
  for (const m of line.matchAll(AMOUNT)) {
    const [whole, before, minus, digits, , decimals, after] = m;
    const currency = code(after) ?? code(before);
    if (!decimals && !currency) continue;
    const start = m.index + whole.length - whole.trimStart().length;
    const end = m.index + whole.trimEnd().length;
    // Part of a date, an article number, a percentage or a size such as "4.5.2026" or "12,50%".
    if (/[\d.,\-/]$/.test(line.slice(0, start)) && !before && !minus) continue;
    if (/^\s?(%|[.,]\d|[-/]\d|\p{L})/u.test(line.slice(end)) && !after) continue;
    const text = decimals && /\d/.test(decimals) ? `${digits},${decimals}` : digits!;
    const money = currency ?? fallbackCurrency;
    // Groups are removed here, because "1.299" alone is a group and "1.299,00" has two kinds of marks.
    const plain = text.replace(/[.'](?=\d{3})/g, "").replace(/,(?=\d{3})/g, "");
    if (decimals && /\d/.test(decimals) && minorDigits(money) !== 2) continue;
    const minor = parseMoney(plain, money);
    if (minor === null) continue;
    found.push({
      at: start,
      end,
      minor,
      negative: Boolean(minus),
      currency,
      unsure: !before && digits!.replace(/\D/g, "").length === 3 && /(?:^|\s)\d{1,3}\s$/.test(line.slice(0, start)),
    });
  }
  return found;
}
