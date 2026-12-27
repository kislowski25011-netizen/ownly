import type { IsoDate } from "@/lib/dates";
import type { ReturnStatus, ReturnWindow } from "./lifecycle";

type SentBack = { status: ReturnStatus; items: { orderItemId: string; quantity: number }[] };

/** Pieces that are in a return. A closed or rejected return gives its pieces back. Mirrors create_return. */
export function piecesGoingBack(returns: SentBack[], only?: ReturnStatus) {
  const pieces: Record<string, number> = {};
  for (const r of returns) {
    if (only ? r.status !== only : r.status === "closed" || r.status === "rejected") continue;
    for (const i of r.items) pieces[i.orderItemId] = (pieces[i.orderItemId] ?? 0) + i.quantity;
  }
  return pieces;
}

/** The one rule for "can still go back", used by the lists, the warnings, the order page and the assistant. */
export const canStillGoBack = (order: {
  returnWindow: Pick<ReturnWindow, "state">;
  openPieces: number;
  keptOn: IsoDate | null;
}) => ["open", "due_soon"].includes(order.returnWindow.state) && order.openPieces > 0 && !order.keptOn;
