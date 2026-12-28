import { addDays, type IsoDate } from "@/lib/dates";
import type { Minor } from "@/lib/money";
import type { OrderInput } from "./schema";
import type { OrderStatus } from "./status";
import { suggestedTotal } from "./total";

export type FormItem = {
  key: string;
  id?: string;
  name: string;
  quantity: string;
  price: Minor | null;
  categoryId: string;
};
export const ARRIVALS = ["today", "yesterday", "before_yesterday", "other", "not_yet"] as const;
export type Arrival = (typeof ARRIVALS)[number];

/** Everything a person can type into the order form. Plain data, so it can wait on the device as a draft. */
export type FormState = {
  retailerName: string;
  /** Null until it is answered. Nothing is assumed. */
  arrival: Arrival | null;
  /** Orders that are on the way or cancelled. Only the edit form offers it. */
  status: OrderStatus;
  deliveredOn: string;
  orderedOn: string;
  fromBusiness: boolean | null;
  items: FormItem[];
  /** What was paid. Null while the sum of the products is used. */
  total: Minor | null;
  orderNumber: string;
  currency: string;
  shipping: Minor | null;
  discount: Minor | null;
  returnDeadline: string;
  notes: string;
  tracking: { carrier: string; number: string };
};

export const emptyItem = (key: string): FormItem => ({ key, name: "", quantity: "1", price: null, categoryId: "" });

export const arrivalDay = (arrival: Arrival, today: IsoDate) =>
  ({ today, yesterday: addDays(today, -1), before_yesterday: addDays(today, -2), other: "", not_yet: "" })[arrival];

export function arrivalOf(day: string, today: IsoDate): Arrival {
  return (["today", "yesterday", "before_yesterday"] as const).find((a) => arrivalDay(a, today) === day) ?? "other";
}

const pieces = (i: FormItem) => Math.max(0, Math.trunc(Number(i.quantity)) || 0);

/** Lines that were opened and never used are no products. One stays, so the form can ask for it. */
export function filledItems(items: FormItem[]) {
  const filled = items.filter((i) => i.id || i.name.trim() || i.price !== null);
  return filled.length ? filled : items.slice(0, 1);
}

/** The sum of the products, shipping and discount, or null as long as one price is missing. */
export function productSum(form: Pick<FormState, "items" | "shipping" | "discount">): Minor | null {
  const items = filledItems(form.items);
  if (items.some((i) => i.price === null)) return null;
  return suggestedTotal({
    items: items.map((i) => ({ quantity: pieces(i), unitPriceMinor: i.price ?? 0 })),
    shippingMinor: form.shipping ?? 0,
    discountMinor: form.discount ?? 0,
  });
}

/**
 * What each product cost, as far as it is known. With one product the rest of the paid amount is its price, if that
 * divides evenly. With several, a missing price stays missing: sharing the total between them would be invented.
 */
export function knownPrices(form: Pick<FormState, "items" | "shipping" | "discount" | "total">): (Minor | null)[] {
  const items = filledItems(form.items);
  const [only] = items;
  if (items.length === 1 && only && only.price === null && form.total !== null) {
    const rest = form.total - (form.shipping ?? 0) + (form.discount ?? 0);
    const count = pieces(only);
    return [rest >= 0 && count > 0 && rest % count === 0 ? rest / count : null];
  }
  return items.map((i) => i.price);
}

export function toInput(
  form: FormState,
  extra: Pick<OrderInput, "requestId" | "documentId" | "mailId" | "seenUpdatedAt"> & {
    hasFile?: boolean;
    askBusiness: boolean;
  },
): OrderInput {
  const items = filledItems(form.items);
  const prices = knownPrices(form);
  // A parcel with a number is on its way.
  const waiting = form.status === "ordered" && form.tracking.number.trim() ? "shipped" : form.status;
  const status = form.arrival === null ? undefined : form.arrival === "not_yet" ? waiting : "delivered";
  return {
    retailerName: form.retailerName,
    orderNumber: form.orderNumber,
    status: status as OrderInput["status"],
    orderedOn: form.orderedOn,
    deliveredOn: status === "delivered" ? form.deliveredOn : "",
    currency: form.currency,
    shippingMinor: form.shipping ?? 0,
    discountMinor: form.discount ?? 0,
    totalMinor: (form.total ?? productSum(form)) as number,
    returnDeadline: form.returnDeadline,
    notes: form.notes,
    fromBusiness: extra.askBusiness ? form.fromBusiness : null,
    items: items.map((i, n) => ({
      id: i.id,
      name: i.name,
      quantity: pieces(i),
      unitPriceMinor: prices[n] ?? null,
      categoryId: i.categoryId,
    })),
    tracking: form.tracking.number.trim() ? form.tracking : undefined,
    requestId: extra.requestId,
    documentId: extra.documentId,
    mailId: extra.mailId,
    seenUpdatedAt: extra.seenUpdatedAt,
    fromFile: extra.hasFile,
  };
}
