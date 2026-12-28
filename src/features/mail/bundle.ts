import { expectedRefund, type Line } from "@/features/returns/refund";
import type { IsoDate } from "@/lib/dates";
import type { Minor } from "@/lib/money";
import { isComplete, NO_DETAILS, type MailDetails } from "./find";
import type { MailKind } from "./kinds";

/** One mail as it waits. `file` says that its invoice or credit note is there. */
export type Waiting = {
  id: string;
  kind: MailKind;
  sender: string | null;
  createdAt: string;
  details: MailDetails;
  file: boolean;
};
/** Everything that mails said about one order. */
export type Bundle = {
  /** The first mail. Its id stands for all of them. */
  id: string;
  mails: Waiting[];
  /** What happened last. */
  kind: MailKind;
  sender: string | null;
  details: MailDetails;
  deliveredOn: IsoDate | null;
  refundedOn: IsoDate | null;
};
export type MailOrder = {
  id: string;
  status: string;
  item: string | null;
  totalMinor: Minor;
  shippingMinor: Minor;
  discountMinor: Minor;
  lines: (Line & { name: string })[];
  returns: { id: string; status: string }[];
};
/** What one press does. "form" opens the order form, "look" leads to the order, because the mails change nothing. */
export type MailStep = "save" | "update" | "form" | "look" | "confirm";

const LATEST: MailKind[] = ["cancelled", "refund", "return", "delivered", "shipping", "order", "invoice"];
type Items = MailDetails["items"];
const sumOf = (items: Items) => items.reduce((sum, i) => sum + i.quantity * i.unitMinor, 0);

/**
 * The products, and the discount that goes with their prices. Shipping mails write the whole name and the price that was
 * paid, invoices often cut the name and take the discount off at the end. The first wins, but only if it explains the
 * total to the cent.
 */
function productsOf(mails: Waiting[], total: Minor | null, shipping: Minor | null, discount: Minor | null) {
  const lists = mails.filter((m) => m.details.items.length);
  const listed = lists.filter((m) => m.details.itemsUnproven).map((m) => m.details.items);
  const goods = total === null ? null : total - (shipping ?? 0);
  if (goods !== null) {
    const paid = listed.find((items) => sumOf(items) === goods);
    if (paid) return { items: paid, itemsUnproven: false, discount: null };
    const full = listed.find((items) => sumOf(items) === goods + (discount ?? 0));
    if (full) return { items: full, itemsUnproven: false, discount };
  }
  const proven = lists.find((m) => !m.details.itemsUnproven);
  if (proven) return { items: proven.details.items, itemsUnproven: false, discount };
  // Without a total they are a suggestion for the form. Against a total that differs they are wrong.
  return { items: total === null ? (listed[0] ?? []) : [], itemsUnproven: true, discount };
}

/** The only value the mails name, or null when they contradict each other. */
function only<T>(values: (T | null)[]): T | null {
  const all = new Set(values.filter((v) => v !== null));
  return all.size === 1 ? [...all][0]! : null;
}

function merge(mails: Waiting[]): Bundle {
  const first = mails[0]!;
  const all = mails.map((m) => m.details);
  const kind = LATEST.find((k) => mails.some((m) => m.kind === k)) ?? first.kind;
  if (first.kind === "confirmation")
    return { ...first, mails, deliveredOn: null, refundedOn: null, details: first.details };
  const dayOf = (k: MailKind) => mails.find((m) => m.kind === k)?.details.day ?? null;
  // The amounts belong together, so they come from one mail.
  const money = all.find((d) => d.total !== null) ?? NO_DETAILS;
  const dated = all.find((d) => d.orderedOn && !d.orderedOnMailDay) ?? all.find((d) => d.orderedOn) ?? NO_DETAILS;
  const trackingNumber = only(all.map((d) => d.trackingNumber));
  const refund = mails.find((m) => m.kind === "refund" && m.details.refund !== null)?.details ?? null;
  return {
    id: first.id,
    mails,
    kind,
    sender: mails.find((m) => m.sender)?.sender ?? null,
    deliveredOn: dayOf("delivered"),
    refundedOn: refund?.day ?? null,
    details: {
      ...NO_DETAILS,
      shop: all.find((d) => d.shop)?.shop ?? null,
      orderNumber: all.find((d) => d.orderNumber)?.orderNumber ?? null,
      orderedOn: dated.orderedOn,
      orderedOnMailDay: dated.orderedOnMailDay,
      currency: money.currency ?? refund?.currency ?? null,
      total: money.total,
      shipping: money.shipping,
      ...productsOf(mails, money.total, money.shipping, money.discount),
      refund: refund?.refund ?? null,
      returned: refund?.returned ?? [],
      sentBackOn: all.find((d) => d.sentBackOn)?.sentBackOn ?? null,
      trackingNumber,
      carrier: trackingNumber ? (all.find((d) => d.trackingNumber && d.carrier)?.carrier ?? null) : null,
      day: first.details.day,
    },
  };
}

/** Mails about the same order become one entry. Two shops can use the same number, so the shop has to fit too. */
export function bundleMails(mails: Waiting[]): Bundle[] {
  const groups: Waiting[][] = [];
  for (const mail of mails) {
    const { orderNumber, trackingNumber, shop } = mail.details;
    const group =
      mail.kind === "confirmation"
        ? undefined
        : groups.find(
            ([head, ...rest]) =>
              head!.kind !== "confirmation" &&
              (orderNumber
                ? head!.details.orderNumber?.toLowerCase() === orderNumber.toLowerCase() &&
                  [head!, ...rest].every((m) => !shop || !m.details.shop || m.details.shop === shop)
                : trackingNumber && [head!, ...rest].some((m) => m.details.trackingNumber === trackingNumber)),
          );
    if (group) group.push(mail);
    else groups.push([mail]);
  }
  return groups.map(merge);
}

const words = (name: string) => name.toLowerCase().split(/[\s,]+/);
/**
 * Which pieces of the order went back. Everything, when the credit note lists as many as were bought. Otherwise each
 * line has to point to exactly one product. Null when it does not, and then the person decides.
 */
export function returnedPieces(lines: MailOrder["lines"], returned: Items): Record<string, number> | null {
  const everything = Object.fromEntries(lines.map((l) => [l.id, l.quantity]));
  const bought = lines.reduce((n, l) => n + l.quantity, 0);
  const back = returned.reduce((n, i) => n + i.quantity, 0);
  if (bought > 0 && (back === bought || (back === 0 && bought === 1))) return everything;
  if (back === 0 || back > bought) return null;
  const pieces: Record<string, number> = {};
  for (const item of returned) {
    const name = words(item.name);
    const fits = lines.filter((l) => {
      const other = words(l.name);
      return l.quantity - (pieces[l.id] ?? 0) >= item.quantity && name.slice(0, 2).every((w, i) => other[i] === w);
    });
    const priced = fits.filter((l) => l.unitPriceMinor === item.unitMinor);
    const match = fits.length === 1 ? fits[0] : priced.length === 1 ? priced[0] : null;
    if (!match) return null;
    pieces[match.id] = (pieces[match.id] ?? 0) + item.quantity;
  }
  return pieces;
}

export type MoneyBack = { returnId: string | null; pieces: Record<string, number>; expected: Minor };
const FINISHED = ["refunded", "rejected", "closed"];
/** The return these mails speak of, or null when there is nothing to record or it is not clear what. */
export function moneyBack({ details: d }: Bundle, order: MailOrder): MoneyBack | null {
  if ((d.refund === null && !d.sentBackOn) || order.status === "cancelled" || order.returns.length > 1) return null;
  const [open] = order.returns;
  if (open && (FINISHED.includes(open.status) || (d.refund === null && open.status !== "initiated"))) return null;
  if (open) return { returnId: open.id, pieces: {}, expected: 0 };
  const pieces = returnedPieces(order.lines, d.returned);
  const expected = pieces && expectedRefund(order, pieces);
  return pieces && expected !== null ? { returnId: null, pieces, expected } : null;
}

const has = (bundle: Bundle, ...kinds: MailKind[]) => bundle.mails.some((m) => kinds.includes(m.kind));
/** What the mails add to an order that is there. */
export function changesFor(bundle: Bundle, order: MailOrder) {
  const open = order.status !== "cancelled";
  return {
    cancelled: has(bundle, "cancelled") && open && order.status !== "delivered",
    parcel: open && has(bundle, "shipping") && (order.status === "ordered" || bundle.details.trackingNumber !== null),
    delivered: open && order.status !== "delivered" && bundle.deliveredOn !== null,
    files: bundle.mails.some((m) => m.file),
    money: moneyBack(bundle, order),
  };
}

export function stepOf(bundle: Bundle, order: MailOrder | null): MailStep {
  if (bundle.kind === "confirmation") return "confirm";
  if (order) return Object.values(changesFor(bundle, order)).some(Boolean) ? "update" : "look";
  // A return or a cancellation alone does not describe an order.
  if (!has(bundle, "order", "invoice", "shipping", "delivered")) return "look";
  // An invoice does not say whether the parcel has arrived, so somebody has to answer that.
  return has(bundle, "order", "shipping", "delivered") && isComplete(bundle.details) ? "save" : "form";
}
