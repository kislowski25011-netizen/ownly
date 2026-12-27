import { hasTwoYearRights, lasts } from "@/features/returns/rights";
import { addMonths, type IsoDate } from "@/lib/dates";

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
  const lasting = purchase.items.some((i) => lasts(i.name, i.category));
  if (!purchase.soldByBusiness || !hasTwoYearRights(purchase.country) || !lasting) return { missing: "unknown" };
  // Never counted from the order: the two years start when the goods arrive.
  if (purchase.status !== "delivered" || !purchase.deliveredOn) return { missing: "delivery" };
  return { endsOn: addMonths(purchase.deliveredOn, 24) };
}
