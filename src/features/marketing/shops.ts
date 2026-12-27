import { addDays, daysBetween, isIsoDate, type IsoDate } from "@/lib/dates";
import type { Translate } from "@/i18n/translate";
import { countsFromOrder, withoutOrderDate, type Shop } from "@/features/orders/estimate";
import {
  getReturnWindow,
  soldByBusiness,
  withdrawalEnd,
  type ReturnPolicyInput,
  type SpecialPeriod,
} from "@/features/returns/lifecycle";
import { REFUND_CHECK_DAYS } from "@/features/returns/refund";
import { statutoryEstimate } from "@/features/returns/rights";

/** The public pages count for people in Germany. In the app the account's country decides. */
const COUNTRY = "DE";
/** How far back a delivery day may lie. Nothing that is counted here runs longer. */
export const OLDEST_DELIVERY_DAYS = 3 * 365;

export type PublicShop = Omit<Shop, "special"> & {
  slug: string;
  policyUrl: string | null;
  checkedOn: IsoDate | null;
  note: string | null;
  special: (SpecialPeriod & { url: string; checkedOn: IsoDate })[];
};
/** A shop whose period was read on its own page. Only these get a page of their own. */
export type CheckedShop = PublicShop & { windowDays: number; policyUrl: string; checkedOn: IsoDate };
export const isChecked = (shop: PublicShop): shop is CheckedShop =>
  shop.windowDays !== null && shop.policyUrl !== null && shop.checkedOn !== null;

/** "c-and-a.com" becomes "c-and-a": short, unique, and what people type anyway. */
export const shopSlug = (name: string, website: string | null) =>
  (website?.replace(/^www\./, "").replace(/\.[a-z]+$/i, "") ?? name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

type Row = {
  id: string;
  name: string;
  website: string | null;
  return_window_days: number | null;
  return_window_basis: string;
  return_policy_url: string | null;
  policy_checked_on: string | null;
  policy_note: string | null;
  sellers: string;
  special: {
    counted_on: string;
    from_on: string;
    to_on: string;
    until_on: string | null;
    days: number | null;
    policy_url: string;
    checked_on: string;
  }[];
};
/** A period without a page behind it is left out: on a public page it would look like a checked one. */
export function toPublicShop(row: Row): PublicShop {
  const checked = row.return_window_days !== null && row.return_policy_url !== null && row.policy_checked_on !== null;
  return {
    id: row.id,
    slug: shopSlug(row.name, row.website),
    name: row.name,
    windowDays: checked ? row.return_window_days : null,
    basis: checked ? row.return_window_basis : "delivery",
    sellers: row.sellers as PublicShop["sellers"],
    policyUrl: checked ? row.return_policy_url : null,
    checkedOn: checked ? row.policy_checked_on : null,
    note: checked ? row.policy_note : null,
    special: checked
      ? row.special.map((p) => ({
          countedOn: p.counted_on as SpecialPeriod["countedOn"],
          from: p.from_on,
          to: p.to_on,
          until: p.until_on,
          days: p.days,
          url: p.policy_url,
          checkedOn: p.checked_on,
        }))
      : [],
  };
}

/** The last day on which an extension can still matter. */
const extensionEnd = (p: SpecialPeriod) => p.until ?? addDays(p.to, p.days ?? 0);
/** Extensions that are over would only confuse. */
export const currentExtensions = (shop: PublicShop, today: IsoDate) =>
  shop.special.filter((p) => extensionEnd(p) >= today);
/**
 * Whether the order day can change the answer: always when the shop counts from it, otherwise only while an extension for
 * some order days would end later than the normal period.
 */
export function orderDayMatters(shop: PublicShop, deliveredOn: IsoDate, today: IsoDate) {
  if (shop.windowDays === null) return false;
  if (shop.basis !== "delivery") return true;
  const normal = addDays(deliveredOn, shop.windowDays);
  return currentExtensions(shop, today).some(
    (p) => p.countedOn === "order" && p.from <= deliveredOn && (p.until ?? addDays(deliveredOn, p.days ?? 0)) > normal,
  );
}
/** True when the delivery day alone decides, also for a parcel that came some weeks ago. */
export const deliveryDayIsEnough = (shop: PublicShop, today: IsoDate) =>
  isChecked(shop) && !countsFromOrder({ ...shop, special: currentExtensions(shop, today) });

type Entries = { deliveredOn: IsoDate; orderedOn: IsoDate | null; fromBusiness: boolean | null };
export type DeadlineCheck = ReturnType<typeof checkDeadline>;

/** Everything the public pages say about one purchase. It only asks the app's own rules and counts nothing itself. */
export function checkDeadline(
  shop: PublicShop | null,
  { deliveredOn, orderedOn, fromBusiness }: Entries,
  { today, t }: { today: IsoDate; t: Translate },
) {
  const retailer: ReturnPolicyInput["retailer"] = shop
    ? { ...shop, special: currentExtensions(shop, today) }
    : { name: t("the shop"), windowDays: null, basis: "delivery" };
  const order = {
    status: "delivered",
    orderedOn: orderedOn ?? deliveredOn,
    orderedOnKnown: orderedOn !== null,
    deliveredOn,
    returnDeadline: null,
    boughtFromBusiness: fromBusiness,
    retailer,
  };
  const orderDateMissing = orderedOn === null && shop !== null && orderDayMatters(shop, deliveredOn, today);
  const window = getReturnWindow(orderDateMissing ? withoutOrderDate(order) : order, {
    today,
    country: COUNTRY,
    reminderDays: 5,
    t,
  });
  const over = window.deadline === null || window.state === "passed";
  return {
    window,
    orderDateMissing,
    /** The last day to declare a withdrawal by law. The shop's own period can end later. */
    legalUntil: withdrawalEnd(order, COUNTRY),
    /** From this day on the app suggests asking for the money, if the parcel goes back today. */
    refundBy: over ? null : addDays(today, REFUND_CHECK_DAYS),
    rights: statutoryEstimate({
      country: COUNTRY,
      status: order.status,
      orderedOn: order.orderedOn,
      deliveredOn,
      today,
      privateSeller: !soldByBusiness(order),
      items: [{ name: "", categorySlug: null, quantity: 1, refundedQuantity: 0 }],
      hasSavedStatutory: false,
    }),
  };
}

export type EntryProblem = "none" | "delivered" | "future" | "old" | "order";
/** What is wrong with the two days, before anything is counted from them. */
export function entryProblem(deliveredOn: string, orderedOn: string, today: IsoDate): EntryProblem {
  if (!isIsoDate(deliveredOn)) return "delivered";
  if (deliveredOn > today) return "future";
  if (daysBetween(deliveredOn, today) > OLDEST_DELIVERY_DAYS) return "old";
  if (orderedOn && (!isIsoDate(orderedOn) || orderedOn > deliveredOn)) return "order";
  return "none";
}

/** The visible weeks of the drawing: as many behind today as ahead of it. */
export const VIEW_DAYS = 42;
/** A day as a position between 0 and 100. Days outside the drawing stop at its edge. */
export const position = (day: IsoDate, today: IsoDate) =>
  Math.min(100, Math.max(0, ((daysBetween(today, day) + VIEW_DAYS) / (2 * VIEW_DAYS)) * 100));
export const isVisible = (day: IsoDate, today: IsoDate) => Math.abs(daysBetween(today, day)) <= VIEW_DAYS;
