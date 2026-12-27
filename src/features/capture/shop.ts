import type { Found } from "./parse";

/** Shops the form already knows: the shared list and the person's own. */
export type KnownShop = { name: string; website?: string | null };

const LEGAL =
  "(?:GmbH(?: ?& ?Co\\.? ?KG(?:aA)?)?|gGmbH|AG(?: ?& ?Co\\.? ?KG)?|SE(?: ?& ?Co\\.? ?KG(?:aA)?)?|KG|OHG|UG(?: ?\\(haftungsbeschränkt\\))?|e\\. ?K\\.|S\\.à ?r\\.l\\.|B\\.V\\.|Ltd\\.?|Limited|Inc\\.?|LLC)";
/** Companies that stand on invoices without being the shop. */
const HELPERS =
  /paypal|klarna|dhl|hermes|dpd|\bgls\b|\bups\b|fedex|deutsche post|bank|sparkasse|giropay|mollie|stripe|adyen|ratepay|versicherung/i;

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const clean = (line: string) => line.replace(/\t/g, " ");

/**
 * A shop counts only where the text says who sold: its web address, its company name, or "your order from ...".
 * A bare name is not enough, because brands stand in product names as well.
 */
export function findShop(lines: string[], shops: KnownShop[]): { found: Found<string> | null; conflict: boolean } {
  const strong = new Map<string, Found<string>>();
  let mentioned = false;
  const add = (value: string, line: string) => {
    const key = value.toLowerCase();
    if (!strong.has(key)) strong.set(key, { value, source: clean(line) });
  };

  for (const { name, website } of shops) {
    // Short names such as "dm" or "OTTO" are also words and first names, so their spelling has to fit exactly.
    const flags = name.length <= 5 ? "u" : "iu";
    const self = `(?<![\\p{L}\\d])${escape(name)}(?![\\p{L}\\d])`;
    const bare = new RegExp(self, flags);
    const company = new RegExp(`${self}(?:\\s[\\p{L}&.-]+){0,3}\\s${LEGAL}(?![\\p{L}])`, flags);
    const sold = new RegExp(
      `(?:bestellung|einkauf|kauf|order|purchase|shopping)\\s(?:bei|from|at|with)\\s${self}`,
      "iu",
    );
    const host = (website ?? `${name.toLowerCase().replace(/[^a-z0-9-]/g, "")}.de`)
      .split("/")[0]!
      .replace(/^www\./, "");
    const stem = host.replace(/\.[a-z.]{2,6}$/, "");
    const address = new RegExp(
      `(?<![\\p{L}\\d-])${escape(stem)}\\.(?:de|com|at|ch|eu|co\\.uk|net|shop)(?![\\p{L}\\d-])`,
      "iu",
    );
    for (const line of lines) {
      if (!bare.test(line) && !address.test(line)) continue;
      mentioned = true;
      if (company.test(line) || sold.test(line) || (stem.length > 1 && address.test(line)) || line.trim() === name)
        add(name, line);
    }
  }
  if (strong.size === 1) return { found: [...strong.values()][0]!, conflict: false };
  if (strong.size > 1) return { found: null, conflict: true };

  // A shop nobody listed yet: "your order from ..." first, then the one company that is named.
  const phrase =
    /(?:[Bb]estellung|[Ee]inkauf|[Oo]rder|[Pp]urchase)\s(?:bei|from|at)\s(?:der |dem |the )?(\p{Lu}[\p{L}\d&'. -]{1,50}?)(?=\s(?:vom|von|ist|wurde|has|is|on|am|und|and)\s|[,!:]|\.?\s*$|\.\s)/u;
  for (const line of lines) {
    const name = phrase.exec(line)?.[1]?.trim();
    if (name && !HELPERS.test(name)) add(name, line);
  }
  if (strong.size === 0) {
    const company = new RegExp(
      `^(?:verkauft von|verkäufer|sold by|seller|rechnung von)?[:\\s]*(\\p{L}[\\p{L}\\d&'. +-]{1,60}?),?\\s${LEGAL}(?![\\p{L}])`,
      "iu",
    );
    for (const line of lines) {
      const name = company.exec(clean(line))?.[1]?.trim();
      if (name && !HELPERS.test(name)) add(name, line);
    }
  }
  if (strong.size === 1) return { found: [...strong.values()][0]!, conflict: false };
  return { found: null, conflict: strong.size > 1 || mentioned };
}
