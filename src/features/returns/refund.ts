import { allocate } from "@/features/spending/calculations";
import { daysBetween, type IsoDate } from "@/lib/dates";
import type { Minor } from "@/lib/money";

export type Line = { id: string; quantity: number; unitPriceMinor: Minor | null };
type PaidOrder = { totalMinor: Minor; shippingMinor: Minor; discountMinor?: Minor; lines: Line[] };
type Pieces = Record<string, number>;

/**
 * What to expect back. A discount is shared by price. Standard delivery comes back only when everything goes back.
 * Null means: a part goes back and its price is not known, so any number would be invented.
 */
export function expectedRefund(
  order: PaidOrder,
  returning: Pieces,
  earlierRefundsMinor: Minor = 0,
  earlierPieces: Pieces = {},
): Minor | null {
  const rest = Math.max(0, order.totalMinor - earlierRefundsMinor);
  const chosen = order.lines.reduce((sum, l) => sum + (returning[l.id] ?? 0), 0);
  if (chosen === 0) return 0;
  if (order.lines.every((l) => (returning[l.id] ?? 0) + (earlierPieces[l.id] ?? 0) >= l.quantity)) return rest;
  if (order.lines.every((l) => !l.unitPriceMinor)) return null;
  if (order.lines.some((l) => l.unitPriceMinor === null)) {
    // Without every price a discount cannot be shared, and the total says nothing about the chosen products.
    const priced = order.lines.filter((l) => (returning[l.id] ?? 0) > 0);
    if (order.discountMinor || priced.some((l) => l.unitPriceMinor === null)) return null;
    return Math.min(
      rest,
      priced.reduce((sum, l) => sum + (l.unitPriceMinor ?? 0) * returning[l.id]!, 0),
    );
  }
  const goods = Math.max(0, order.totalMinor - order.shippingMinor);
  const parts = allocate(
    goods,
    order.lines.map((l) => l.quantity * (l.unitPriceMinor ?? 0)),
  );
  const share = order.lines.reduce(
    (sum, l, i) => sum + Math.round((parts[i]! * (returning[l.id] ?? 0)) / l.quantity),
    0,
  );
  return Math.min(rest, share);
}

type Refund = { status: string; expectedMinor: Minor; receivedMinor: Minor };
/** What is still to come. Money can arrive in parts. */
export const openAmount = (refund: Refund | null | undefined): Minor =>
  refund?.status === "pending" ? Math.max(0, refund.expectedMinor - refund.receivedMinor) : 0;
/** What an earlier return or credit takes from the amount that can still come back. */
export const usedAmount = (refund: Refund): Minor =>
  refund.status === "pending" ? Math.max(refund.expectedMinor, refund.receivedMinor) : refund.receivedMinor;

/** After this many days without money we suggest asking the shop. EU law generally expects refunds within 14 days. */
export const REFUND_CHECK_DAYS = 14;

/**
 * Where the money of one return stands. "asked" gives the shop two weeks to answer before we speak up again,
 * "short" means that a part arrived and the person wants the rest.
 */
export function moneyState(
  r: { status: string; shippedOn: IsoDate | null; askedOn: IsoDate | null; refund: Refund | null },
  today: IsoDate,
): "none" | "waiting" | "asked" | "short" | "late" {
  if (!["shipped", "received", "refund_pending"].includes(r.status)) return "none";
  if (r.askedOn && daysBetween(r.askedOn, today) <= REFUND_CHECK_DAYS) return "asked";
  if (r.refund && r.refund.receivedMinor > 0 && openAmount(r.refund) > 0) return "short";
  return r.askedOn || (r.shippedOn && daysBetween(r.shippedOn, today) > REFUND_CHECK_DAYS) ? "late" : "waiting";
}

/** One sum per currency, largest first. Currencies are never added up. */
export function openRefunds(returns: { order: { currency: string }; refund: Refund | null }[]) {
  const sums = new Map<string, Minor>();
  for (const r of returns) {
    const open = openAmount(r.refund);
    if (open > 0) sums.set(r.order.currency, (sums.get(r.order.currency) ?? 0) + open);
  }
  return [...sums].map(([currency, minor]) => ({ currency, minor })).sort((a, b) => b.minor - a.minor);
}
