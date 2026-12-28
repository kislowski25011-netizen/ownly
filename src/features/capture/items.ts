import type { Minor } from "@/lib/money";
import { NOT_A_PRODUCT } from "./lines";
import type { Found } from "./parse";
import { readAmounts, type ReadAmount } from "./values";

export type FoundItem = { name: string; quantity: number; unitMinor: Minor };
type Row = { name: string; quantity: number; unitMinor: Minor; lineMinor: Minor; source: string; open: boolean };

const QUANTITY_FIRST = /^(\d{1,3})\s?(?:x|×|stk\.?|stück|pcs\.?|pieces?)\s+/iu;
const QUANTITY_LAST =
  /[\s,(]+(?:(?:menge|anzahl|qty|quantity)[:\s]*)?(\d{1,3})(?:\s?(?:x|×|stk\.?|stück|pcs\.?))?\)?$/iu;
const LABELLED = /(?:menge|anzahl|qty|quantity)[:\s]+(\d{1,3})(?!\d)/iu;

const tidy = (name: string) =>
  name
    .replace(/^\d{8,14}\s+(?=\p{L})/u, "")
    .replace(/\t/g, " ")
    .replace(/\b\d{1,2}(?:[.,]\d)?\s?%/g, "")
    .replace(/\(?\b(?:art(?:ikel)?\.?[- ]?(?:nr|nummer)|sku|item no)\.?:?\s*[\w-]+\)?/giu, "")
    .replace(/\s+/g, " ")
    .replace(/^[\s,;:|•·*-]+|[\s,;:|•·*(-]+$/g, "")
    .slice(0, 200);

/**
 * Some tables name the tax and a reduction between the price and the sum of a line. The tax goes. With a reduction the
 * line counts with its full price, because the reductions are taken off once at the end of the invoice.
 */
function withoutExtras(line: string, amounts: ReadAmount[]): ReadAmount[] | null {
  const sum = amounts.at(-1);
  if (!sum || amounts.length < 3) return amounts;
  const rates = [...line.matchAll(/(?<![\d.,])(\d{1,2}(?:[.,]\d)?)\s?%/g)].map((m) => Number(m[1]!.replace(",", ".")));
  const isTax = (minor: Minor) => rates.some((r) => Math.abs((sum.minor * r) / (100 + r) - minor) <= 1);
  const rest = amounts.filter((a, i) => i === 0 || a === sum || a.negative || !isTax(a.minor));
  const off = rest.filter((a) => a.negative);
  if (off.length === 0) return rest;
  const [unit, reduction, last] = rest;
  if (rest.length !== 3 || off.length !== 1 || !reduction!.negative) return null;
  return [unit!, { ...last!, minor: last!.minor + reduction!.minor }];
}

/** One line of a product table, or null. `open` marks a single price that is per piece or for the line. */
function readRow(line: string, currency: string, position: number): Row | null {
  const amounts = withoutExtras(line, readAmounts(line, currency));
  if (!amounts || amounts.length < 1 || amounts.length > 3 || amounts.some((a) => a.negative || a.unsure)) return null;
  let rest = line.slice(0, amounts[0]!.at).trim();
  // Something follows the amounts, so this is a sentence, not a row.
  if (/\p{L}{3,}/u.test(line.slice(amounts.at(-1)!.end)) || NOT_A_PRODUCT.test(rest)) return null;
  const source = line.replace(/\t/g, " ");

  let quantity: number | null = null;
  const first = QUANTITY_FIRST.exec(rest);
  const labelled = LABELLED.exec(rest);
  if (first) [quantity, rest] = [Number(first[1]), rest.slice(first[0].length)];
  else if (labelled) [quantity, rest] = [Number(labelled[1]), rest.replace(labelled[0], "")];

  if (amounts.length === 1) {
    // A lone 1 in a column of its own is the quantity. Any other number there may be a size.
    const name = tidy(quantity === null ? rest.replace(/\t\s*1$/, "") : rest);
    if (!/\p{L}{2}/u.test(name)) return null;
    const minor = amounts[0]!.minor;
    return { name, quantity: quantity ?? 1, unitMinor: minor, lineMinor: minor, source, open: (quantity ?? 1) > 1 };
  }

  // Price each and price of the line. Net prices in front are left to the check of the sum.
  const [unit, sum] = [amounts.at(-2)!.minor, amounts.at(-1)!.minor];
  if (unit === 0 || sum % unit !== 0) return null;
  const pieces = sum / unit;
  if (pieces < 1 || pieces > 999 || (quantity !== null && quantity !== pieces)) return null;
  if (quantity === null) {
    const last = QUANTITY_LAST.exec(rest.replace(/\s*\d{1,2}(?:[.,]\d)?\s?%\s*$/, ""));
    if (last && Number(last[1]) === pieces) rest = rest.slice(0, last.index);
    else if (pieces > 1 && !new RegExp(`^(?:\\d{1,3}\\.?\\s)?${pieces}\\s`).test(rest)) return null;
  }
  // A running number, the quantity, or both in front of the name.
  const lead = /^(\d{1,3})\.?\s+(?:(\d{1,3})\s+)?(?=\p{L})/u.exec(rest);
  if (lead && [position, pieces].includes(Number(lead[1])) && (!lead[2] || Number(lead[2]) === pieces))
    rest = rest.slice(lead[0].length);
  const name = tidy(rest);
  return /\p{L}{2}/u.test(name)
    ? { name, quantity: pieces, unitMinor: unit, lineMinor: sum, source, open: false }
    : null;
}

/** Mails often put the price below the product. */
function joined(lines: string[]) {
  const all: string[] = [];
  for (const line of lines) {
    const onlyAmount = /\d[.,]\d{2}/.test(line) && !/\p{L}/u.test(line.replace(/EUR|CHF|GBP|USD|Euro/g, ""));
    const before = all.at(-1);
    if (
      onlyAmount &&
      before &&
      !/\d[.,]\d{2}(?!\d)/.test(before) &&
      /\p{L}{2}/u.test(before) &&
      !NOT_A_PRODUCT.test(before)
    )
      all[all.length - 1] = `${before}\t${line}`;
    else all.push(line);
  }
  return all;
}

/** Size and colour below a price, down to the article number that closes the product. */
function variantBelow(lines: string[], at: number): string[] {
  const below = lines.slice(at + 1, at + 5);
  const end = below.findIndex((l) => /^\d{8,14}$/.test(l));
  const variant = end > 0 ? below.slice(0, end) : [];
  return variant.every((l) => l.length <= 40 && !/\d[.,]\d{2}(?!\d)|https?:/.test(l)) ? variant : [];
}

/**
 * The products of a mail that names no total. Nothing in it proves them, so they only count once a total from
 * another mail about the same order does.
 */
export function listItems(lines: string[], currency: string): FoundItem[] {
  const rows: FoundItem[] = [];
  const all = joined(lines);
  all.forEach((line, i) => {
    const [paid, before, ...more] = readAmounts(line, currency);
    // Reduced: the price that was paid, and behind it the old one that is crossed out.
    const reduced = paid && before && more.length === 0 && before.minor > paid.minor && before.minor % paid.minor !== 0;
    const row = readRow(reduced ? line.slice(0, before.at) : line, currency, rows.length + 1);
    if (!row || row.open) return;
    const name = [row.name, ...variantBelow(all, i)].join(", ").slice(0, 200);
    rows.push({ name, quantity: row.quantity, unitMinor: row.unitMinor });
  });
  return rows.length > 40 ? [] : rows;
}

/**
 * Products are filled in only when they explain the total to the cent (`target` is the total without shipping and
 * before the discount). Everything else would be a guess that looks like a fact.
 */
export function findItems(
  lines: string[],
  { currency, target }: { currency: string; target: Minor },
): { found: Found<FoundItem>[]; unclear: boolean } {
  const rows: Row[] = [];
  for (const line of joined(lines)) {
    const row = readRow(line, currency, rows.length + 1);
    if (row) rows.push(row);
  }
  if (rows.length === 0 || rows.length > 100) return { found: [], unclear: rows.length > 100 };
  const sum = (perPiece: boolean) =>
    rows.reduce((s, r) => s + (r.open && perPiece ? r.lineMinor * r.quantity : r.lineMinor), 0);
  const [asLine, asPiece] = [sum(false) === target, sum(true) === target];
  if (!asLine && !asPiece) return { found: [], unclear: true };
  const found: Found<FoundItem>[] = [];
  for (const r of rows) {
    const unit = r.open && asLine ? r.lineMinor / r.quantity : r.unitMinor;
    // 3 pieces for 10,00 have no exact price each.
    if (!Number.isInteger(unit)) return { found: [], unclear: true };
    found.push({ value: { name: r.name, quantity: r.quantity, unitMinor: unit }, source: r.source });
  }
  return { found, unclear: false };
}
