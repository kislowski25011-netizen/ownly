import type { PlainMessage } from "@/i18n/translate";
import type { Order } from "./queries";

export type OrderGroup = "open" | "coming" | "done";
export const GROUPS: { key: OrderGroup; title: PlainMessage }[] = [
  { key: "open", title: "Return or refund open" },
  { key: "coming", title: "Still to come" },
  { key: "done", title: "Done||nothing left to do" },
];

type Facts = Pick<Order, "status" | "keptOn"> & {
  returns: Pick<Order["returns"][number], "status">[];
  returnWindow: Pick<Order["returnWindow"], "state" | "deadline">;
};

const returnable = (order: Facts) =>
  order.keptOn === null && (order.returnWindow.state === "open" || order.returnWindow.state === "due_soon");

export function groupOf(order: Facts): OrderGroup {
  if (order.status === "cancelled") return "done";
  if (order.returns.some((r) => !["refunded", "closed", "rejected"].includes(r.status))) return "open";
  if (order.status !== "delivered") return "coming";
  return returnable(order) ? "open" : "done";
}

/** The three groups that have something in them. What can still be returned comes with the nearest deadline first. */
export function groupOrders<T extends Facts>(orders: T[]) {
  const deadline = (o: T) => (returnable(o) ? (o.returnWindow.deadline ?? "9999") : "9999");
  return GROUPS.map(({ key, title }) => {
    const group = orders.filter((o) => groupOf(o) === key);
    if (key === "open") group.sort((a, b) => deadline(a).localeCompare(deadline(b)));
    return { key, title, orders: group };
  }).filter((g) => g.orders.length > 0);
}
