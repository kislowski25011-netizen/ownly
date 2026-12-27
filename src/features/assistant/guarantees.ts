import { addMonths, type IsoDate } from "@/lib/dates";

/** At least two years against the seller. EU rules, checked for these countries only (docs: rules review, part D). */
const TWO_YEARS = new Set(
  "AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE IS NO".split(" "),
);
const USED = /gebraucht|second[ -]?hand|refurbished|generalüberholt|b-ware|vintage|\bused\b|pre-?owned/i;

type Purchase = {
  country: string;
  status: string;
  deliveredOn: IsoDate | null;
  /** False when the seller may be a private person, who usually owes nothing of the kind. */
  soldByBusiness: boolean;
  items: { name: string; category: string | null }[];
};
export type RightsEstimate = { endsOn: IsoDate } | { missing: "delivery" | "unknown" };

/** The date until which the legal rights against the seller usually last at least. Always an estimate, never stored. */
export function estimateRights(purchase: Purchase): RightsEstimate {
  const lasting = purchase.items.some((i) => !USED.test(i.name) && i.category !== "groceries");
  if (!purchase.soldByBusiness || !TWO_YEARS.has(purchase.country) || !lasting) return { missing: "unknown" };
  // Never counted from the order: the two years start when the goods arrive.
  if (purchase.status !== "delivered" || !purchase.deliveredOn) return { missing: "delivery" };
  return { endsOn: addMonths(purchase.deliveredOn, 24) };
}
