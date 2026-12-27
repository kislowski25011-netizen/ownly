import { addMonths, type IsoDate } from "@/lib/dates";

/** EU, Norway and Iceland: at least two years for new goods from a business. Other countries were not verified. */
const TWO_YEARS = new Set(
  "AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE IS NO".split(" "),
);
const USED = /gebraucht|second[ -]?hand|refurbished|generalüberholt|b-ware|vintage|\bused\b|pre-?owned/i;
const NOT_LASTING = new Set(["groceries"]);
/** Section 475e of the German Civil Code: purchases from this day on get 12 more months after a repair. */
const REPAIR_EXTENDS_FROM = "2026-07-31";

export const hasTwoYearRights = (country: string) => TWO_YEARS.has(country);
export const repairExtends = (country: string, orderedOn: IsoDate) =>
  country === "DE" && orderedOn >= REPAIR_EXTENDS_FROM;

type RightsInput = {
  country: string;
  status: string;
  orderedOn: IsoDate;
  deliveredOn: IsoDate | null;
  today: IsoDate;
  /** Bought from a private person, or not known on a marketplace where private people sell as well. */
  privateSeller: boolean;
  items: { name: string; categorySlug: string | null; quantity: number; refundedQuantity: number }[];
  hasSavedStatutory: boolean;
  repairedOn?: IsoDate | null;
};
export type Rights = {
  startsOn: IsoDate;
  endsOn: IsoDate;
  /** Until then a defect is usually presumed to have been there from the start. */
  easierProofUntil: IsoDate;
  extended: boolean;
  over: boolean;
  onlySomeItems: boolean;
};

/** Counted on every view and never stored, like the return date. Null means: show nothing. */
export function statutoryEstimate(o: RightsInput): Rights | null {
  if (o.hasSavedStatutory || o.privateSeller || o.status !== "delivered" || !o.deliveredOn) return null;
  if (!hasTwoYearRights(o.country)) return null;
  const covered = o.items.filter((i) => i.refundedQuantity < i.quantity && lasts(i.name, i.categorySlug));
  if (covered.length === 0) return null;
  let endsOn = addMonths(o.deliveredOn, 24);
  const extended =
    repairExtends(o.country, o.orderedOn) &&
    Boolean(o.repairedOn && o.repairedOn >= o.deliveredOn && o.repairedOn <= endsOn);
  if (extended) endsOn = addMonths(o.deliveredOn, 36);
  return {
    startsOn: o.deliveredOn,
    endsOn,
    easierProofUntil: addMonths(o.deliveredOn, 12),
    extended,
    over: endsOn < o.today,
    onlySomeItems: covered.length < o.items.length,
  };
}
/** Used goods can have a shorter period and food has none, so no date is estimated for them. */
export const lasts = (name: string, category: string | null) => !USED.test(name) && !NOT_LASTING.has(category ?? "");
export const looksUsed = (name: string) => USED.test(name);
