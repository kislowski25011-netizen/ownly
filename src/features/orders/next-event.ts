import { nextReturnStep } from "@/features/returns/lifecycle";
import { canStillGoBack } from "@/features/returns/pieces";
import { moneyState, openAmount, REFUND_CHECK_DAYS, usedAmount } from "@/features/returns/refund";
import { addDays, type IsoDate } from "@/lib/dates";
import type { Minor } from "@/lib/money";
import type { Tone } from "./lifeline";
import type { Order } from "./queries";

type ReturnOf = Pick<Order["returns"][number], "id" | "status" | "createdAt" | "declaredOn" | "shippedOn" | "askedOn">;
type RefundOf = Pick<Order["refunds"][number], "returnId" | "status" | "expectedMinor" | "receivedMinor">;
export type EventOrder = Pick<
  Order,
  | "status"
  | "orderedOn"
  | "orderedOnKnown"
  | "deliveredOn"
  | "keptOn"
  | "openPieces"
  | "returnWindow"
  | "withdrawalUntil"
> & {
  returns: ReturnOf[];
  refunds: RefundOf[];
  shipments: Pick<Order["shipments"][number], "status" | "estimatedOn">[];
};

export type NextEvent = {
  kind: "declare" | "send" | "money" | "parcel" | "window";
  start: IsoDate | null;
  /** Null when nobody knows the day. */
  end: IsoDate | null;
  estimated: boolean;
  tone: Tone;
  returnId?: string;
};

/** The day a parcel is due, the last one when there are several. */
export const expectedArrival = (order: { shipments: { estimatedOn: IsoDate | null }[] }): IsoDate | null =>
  order.shipments
    .map((s) => s.estimatedOn)
    .filter((d): d is IsoDate => Boolean(d))
    .sort()
    .at(-1) ?? null;

/** The colour of money on its way back, the same in every list and on every line. */
export function moneyTone(
  r: { status: string; shippedOn?: IsoDate | null; askedOn?: IsoDate | null },
  refund: RefundOf | null,
  today: IsoDate,
): "transit" | "warning" | "danger" {
  const sentOn = r.shippedOn ?? null;
  const state = moneyState({ status: r.status, shippedOn: sentOn, askedOn: r.askedOn ?? null, refund }, today);
  if (state === "asked") return "warning";
  const late = state === "late" || (sentOn !== null && addDays(sentOn, REFUND_CHECK_DAYS) < today);
  return late ? "danger" : state === "short" ? "warning" : "transit";
}

/** What a return waits for: to be sent, or for its money. Null once it is over. */
export function returnEvent(
  r: Omit<ReturnOf, "createdAt">,
  refund: RefundOf | null,
  order: Pick<EventOrder, "deliveredOn" | "returnWindow" | "withdrawalUntil">,
  today: IsoDate,
): NextEvent | null {
  if (r.status === "initiated") {
    const next = nextReturnStep(r, order.returnWindow, order.withdrawalUntil, today);
    const end = next.step === "late" ? next.ended : next.by;
    return {
      kind: next.step === "declare" ? "declare" : "send",
      start: r.declaredOn ?? order.deliveredOn,
      end,
      estimated: next.estimated,
      tone: end !== null && end < today ? "danger" : "warning",
      returnId: r.id,
    };
  }
  const state = moneyState({ ...r, refund }, today);
  if (state === "none") return null;
  // Our own expectation, not a date from the shop. That is why it is always marked as estimated.
  const end = r.shippedOn && addDays(r.shippedOn, REFUND_CHECK_DAYS);
  return {
    kind: "money",
    start: r.shippedOn,
    end,
    estimated: true,
    tone: moneyTone(r, refund, today),
    returnId: r.id,
  };
}

/** The one dated thing that comes next for a purchase. The lists, the horizon and the returns page all ask here. */
export function nextEvent(order: EventOrder, today: IsoDate): NextEvent | null {
  if (order.status === "cancelled") return null;
  if (order.status !== "delivered") {
    const end = expectedArrival(order);
    const problem = order.shipments.some((s) => s.status === "problem");
    return {
      kind: "parcel",
      start: order.orderedOnKnown ? order.orderedOn : null,
      end,
      estimated: false,
      tone: problem ? "danger" : end !== null && end < today ? "warning" : "transit",
    };
  }
  const w = order.returnWindow;
  const goesBack = canStillGoBack(order);
  const window: NextEvent | null = goesBack
    ? {
        kind: "window",
        start: order.deliveredOn ?? (order.orderedOnKnown ? order.orderedOn : null),
        end: w.deadline,
        estimated: w.estimated,
        tone: w.state === "due_soon" ? "warning" : "accent",
      }
    : null;
  const back = [...order.returns]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((r) => returnEvent(r, order.refunds.find((x) => x.returnId === r.id) ?? null, order, today))
    .filter((e) => e !== null);
  // Something to send comes first, then a window that closes soon, then money: the order of the order page.
  return (
    back.find((e) => e.kind !== "money") ??
    (w.state === "due_soon" ? window : null) ??
    back.find((e) => e.tone === "danger") ??
    back[0] ??
    window
  );
}

/** Delivered, not kept, and nobody knows until when it can go back. */
export const windowUnknown = (order: Pick<EventOrder, "status" | "returnWindow" | "openPieces" | "keptOn">) =>
  order.status === "delivered" && order.returnWindow.state === "unknown" && order.openPieces > 0 && !order.keptOn;

/** What the pieces that can still go back are worth: everything that was paid and did not come back another way. */
export const valueOfRest = (order: { totalMinor: Minor; refunds: RefundOf[] }): Minor =>
  Math.max(0, order.totalMinor - order.refunds.reduce((sum, r) => sum + usedAmount(r), 0));

export const openRefundOf = (order: { refunds: RefundOf[] }, returnId: string) =>
  openAmount(order.refunds.find((r) => r.returnId === returnId));
