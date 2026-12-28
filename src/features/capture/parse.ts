import type { Message } from "@/i18n/translate";
import type { IsoDate } from "@/lib/dates";
import type { Minor } from "@/lib/money";
import { findItems, type FoundItem } from "./items";
import { cells, LABELS, toLines } from "./lines";
import { findShop, type KnownShop } from "./shop";
import { readAmounts, readDates, type ReadAmount } from "./values";

/** A value together with the line it was read from, so a person can compare both. */
export type Found<T> = { value: T; source: string };

export type Capture = {
  shop: Found<string> | null;
  orderNumber: Found<string> | null;
  orderedOn: Found<IsoDate> | null;
  currency: Found<string> | null;
  total: Found<Minor> | null;
  shipping: Found<Minor> | null;
  discount: Found<Minor> | null;
  /** Only when the products add up to the total. Prices are per piece. */
  items: Found<FoundItem>[];
  /** What was there but not clear. It is said, never filled in. */
  unclear: Message[];
};

/** One answer, no answer, or several that contradict each other. */
type Answer<T> = { found: Found<T> | null; conflict: boolean };
const NOTHING = { found: null, conflict: false };

function agree<T>(all: Found<T>[]): Answer<T> {
  if (all.length === 0) return NOTHING;
  return new Set(all.map((f) => f.value)).size === 1
    ? { found: all[0]!, conflict: false }
    : { found: null, conflict: true };
}

/** What stands behind a label: in the same line, below it, or in the same column of the next line. */
function behind(lines: string[], label: RegExp): { text: string; source: string }[] {
  return lines.flatMap((line, i) => {
    const match = label.exec(line);
    if (!match) return [];
    const next = lines[i + 1] ?? "";
    const [heads, values] = [cells(line), cells(next)];
    const column = heads.findIndex((h) => label.test(h));
    if (heads.length > 1 && heads.length === values.length && !/\d/.test(line))
      return [{ text: values[column]!, source: `${heads[column]}: ${values[column]}` }];
    const text = line.slice(match.index + match[0].length).replace(/^[\s:#.]+/, "");
    if (text) return [{ text, source: line.replace(/\t/g, " ") }];
    return next ? [{ text: next, source: `${line.replace(/\t/g, " ")} ${next.replace(/\t/g, " ")}` }] : [];
  });
}

function findOrderNumber(lines: string[]): Answer<string> {
  for (const label of LABELS.orderNumber) {
    const answer = agree(
      behind(lines, label).flatMap(({ text, source }) => {
        const value = /^[A-Z0-9][A-Z0-9_./-]{2,39}/i.exec(text)?.[0].replace(/[._/-]+$/, "");
        // A real number has digits, and is neither a date nor an amount.
        const usable =
          value && (value.match(/\d/g)?.length ?? 0) >= 3 && !/^\d{1,2}[./-]\d{1,2}[./-]\d{2,4}$/.test(value);
        return usable && !/^\d+[.,]\d{2}$/.test(value) ? [{ value, source }] : [];
      }),
    );
    if (answer.found || answer.conflict) return answer;
  }
  return NOTHING;
}

function findOrderDate(lines: string[], today: IsoDate): Answer<IsoDate> {
  const dates = behind(lines, LABELS.orderDate).flatMap(({ text, source }) => {
    const first = readDates(text)[0];
    // The date has to follow the label directly, otherwise it belongs to something else in the line.
    return first && first.at <= 14 ? [{ value: first.date, source }] : [];
  });
  if (dates.some((d) => d.value === null || d.value > today || d.value < "2000-01-01"))
    return { found: null, conflict: true };
  return agree(dates as Found<IsoDate>[]);
}

/** The paid amount in a line that may also name the tax. Null when it stays open which one is meant. */
function paidIn(line: string, amounts: ReadAmount[]): ReadAmount | null {
  if (amounts.some((a) => a.unsure || a.negative)) return null;
  if (amounts.length === 1) return amounts[0]!;
  const largest = amounts.reduce((a, b) => (b.minor > a.minor ? b : a));
  const others = amounts.filter((a) => a !== largest).map((a) => a.minor);
  const taxes = [...line.matchAll(/(\d{1,2}(?:[.,]\d)?)\s?%/g)].map((m) => Number(m[1]!.replace(",", ".")));
  const isTax = (minor: Minor) => taxes.some((r) => Math.abs((largest.minor * r) / (100 + r) - minor) <= 1);
  const addsUp = others.length === 2 && others[0]! + others[1]! === largest.minor;
  return addsUp || others.every((o) => o === largest.minor || isTax(o)) ? largest : null;
}

function findAmount(lines: string[], label: RegExp, skip: RegExp, currency: string): Answer<ReadAmount> {
  const all: Found<ReadAmount>[] = [];
  let unclear = false;
  lines.forEach((line, i) => {
    const match = label.exec(line);
    if (!match || skip.test(line)) return;
    const own = readAmounts(line.slice(match.index), currency);
    // An amount alone in the next line belongs to a label that has none.
    const next = lines[i + 1] ?? "";
    const below = own.length === 0 && /\d/.test(line.slice(match.index)) === false ? readAmounts(next, currency) : [];
    const usesNext = below.length > 0 && next.replace(/[\d.,'\s€£$-]|[A-Z]{3}/g, "") === "";
    const amounts = own.length ? own : usesNext ? below : [];
    if (amounts.length === 0) return;
    const value = paidIn(line, amounts);
    if (value) all.push({ value, source: (usesNext && !own.length ? `${line} ${next}` : line).replace(/\t/g, " ") });
    else unclear = true;
  });
  const distinct = new Set(all.map((f) => `${f.value.minor}`));
  if (distinct.size > 1 || (unclear && distinct.size === 0)) return { found: null, conflict: true };
  return { found: all.find((f) => f.value.currency) ?? all[0] ?? null, conflict: false };
}

/**
 * Reads the text of an invoice or an order confirmation. Runs on the person's own device, without AI.
 * The rule for everything here: one clear answer, or none. Whoever saves has seen the line it came from.
 */
export function readPurchase(text: string, context: { shops: KnownShop[]; today: IsoDate; currency: string }): Capture {
  const lines = toLines(text);
  const unclear: Message[] = [];
  const result: Capture = {
    shop: null,
    orderNumber: null,
    orderedOn: null,
    currency: null,
    total: null,
    shipping: null,
    discount: null,
    items: [],
    unclear,
  };
  const take = <T>(answer: Answer<T>, problem: Message) => {
    if (answer.conflict) unclear.push(problem);
    return answer.found;
  };

  const shop = findShop(lines, context.shops);
  result.shop = take(shop, "Several possible shops are named in it. Enter the right one.");
  result.orderNumber = take(findOrderNumber(lines), "There is more than one order number in it.");
  result.orderedOn = take(findOrderDate(lines, context.today), "The order date is not clear. Compare it yourself.");

  if (lines.some((l) => LABELS.creditNote.test(l))) {
    unclear.push("This looks like a credit note, not a purchase. Amounts were not filled in.");
    return result;
  }

  const strong = findAmount(lines, LABELS.total, LABELS.notTotal, context.currency);
  const total =
    strong.found || strong.conflict ? strong : findAmount(lines, LABELS.weakTotal, LABELS.notTotal, context.currency);
  const paid = take(total, "There is more than one possible total in it. Enter what you paid.");
  if (!paid) return result;

  const named = new Set(lines.flatMap((l) => readAmounts(l, context.currency).flatMap((a) => a.currency ?? [])));
  const currency = paid.value.currency ?? (named.size === 1 ? [...named][0]! : null);
  if (!currency && named.size > 1) {
    unclear.push("Several currencies are named in it. Enter what you paid.");
    return result;
  }
  if (currency) result.currency = { value: currency, source: paid.source };
  else unclear.push("No currency was found. Check that it is the right one.");
  result.total = { value: paid.value.minor, source: paid.source };

  const used = currency ?? context.currency;
  const free = lines.find((l) => LABELS.shipping.test(l) && LABELS.free.test(l) && !readAmounts(l, used).length);
  const shipping = take(
    findAmount(lines, LABELS.shipping, LABELS.notShipping, used),
    "The shipping cost is not clear.",
  );
  const discount = findAmount(
    lines.map((l) => l.replace(/[-–−](?=\s?(?:€|£|\$|[A-Z]{3})?\s?\d+[.,]\d{2})/g, "")),
    LABELS.discount,
    LABELS.notDiscount,
    used,
  );
  if (shipping && shipping.value.minor > 0) result.shipping = { value: shipping.value.minor, source: shipping.source };
  else if (free) result.shipping = { value: 0, source: free.replace(/\t/g, " ") };
  const off = take(discount, "The discount is not clear.");
  if (off && off.value.minor > 0) result.discount = { value: off.value.minor, source: off.source };

  const items = findItems(lines, {
    currency: used,
    target: result.total.value - (result.shipping?.value ?? 0) + (result.discount?.value ?? 0),
  });
  result.items = items.found;
  if (items.unclear) unclear.push("The products could not be told apart reliably. Enter them yourself.");
  return result;
}

export type Credit = { orderNumber: string | null; currency: string; amount: Minor; items: FoundItem[] };

/** A credit note: what goes back to the person and for which products. Null when it is none or the amount is unclear. */
export function readCredit(text: string, { currency }: { currency: string }): Credit | null {
  const lines = toLines(text);
  if (!lines.some((l) => LABELS.creditNote.test(l))) return null;
  const amount = findAmount(lines, LABELS.total, LABELS.notTotal, currency).found;
  if (!amount) return null;
  const used = amount.value.currency ?? currency;
  const positive = lines.map((l) => l.replace(/[-–−](?=\s?\d+[.,]\d{2})/g, ""));
  const fee = findAmount(positive, LABELS.returnFee, LABELS.notTotal, used).found?.value.minor ?? 0;
  const { found } = findItems(lines, { currency: used, target: amount.value.minor + fee });
  return {
    orderNumber: findOrderNumber(lines).found?.value ?? null,
    currency: used,
    amount: amount.value.minor,
    items: found.map((i) => i.value),
  };
}

export const foundAnything = (c: Capture) =>
  Boolean(c.shop || c.orderNumber || c.orderedOn || c.total || c.items.length > 0);
