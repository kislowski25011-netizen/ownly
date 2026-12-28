import type { PlainMessage, Translate } from "@/i18n/translate";
import { RETURN_LABELS } from "@/features/returns/lifecycle";
import { formatDay } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { fileHref, invoiceOf } from "./glance";
import type { Stage } from "./lifeline";
import type { Order } from "./queries";

export type ItemFact = {
  key: "delivery" | "invoice" | "return" | "refund";
  label: PlainMessage;
  value: string;
  /** Where the value leads. */
  href?: string;
  /** A file that belongs to it. */
  file?: { href: string; label: PlainMessage };
};
type FactOrder = Pick<Order, "status" | "currency" | "returns" | "refunds" | "documents">;

/**
 * Everything saved about one product: where it is, its invoice, whether it went back and what came back for it. The
 * products of an order can end differently, so each one has its own answer.
 */
export function itemFacts(
  item: { id: string },
  order: FactOrder,
  stages: Pick<Stage, "key" | "label" | "detail">[],
  { t, locale, today }: { t: Translate; locale: string; today: string },
): ItemFact[] {
  const day = (d: string) => formatDay(d, locale, today);
  const delivery = stages.find((s) => s.key === "delivered");
  const invoice = invoiceOf(order);
  const facts: ItemFact[] = [];
  if (delivery) facts.push({ key: "delivery", label: "Delivery", value: [delivery.label, delivery.detail].join(", ") });
  facts.push({
    key: "invoice",
    label: "Invoice",
    value: invoice ? "" : t("Not saved yet"),
    file: invoice && { href: fileHref(invoice.id), label: "Open invoice" },
  });

  // The newest first: after a rejected return a product can be sent back again.
  const [back] = order.returns
    .filter((r) => r.items.some((i) => i.orderItemId === item.id))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (!back) {
    if (order.status !== "cancelled") facts.push({ key: "return", label: "Return", value: t("Not sent back") });
    return facts;
  }
  const over = back.status === "refunded" || back.status === "refund_pending";
  facts.push({
    key: "return",
    label: "Return",
    value: [t(over ? "Sent back" : RETURN_LABELS[back.status]), back.shippedOn && day(back.shippedOn)]
      .filter(Boolean)
      .join(", "),
    href: `/returns/${back.id}`,
  });
  const refund = order.refunds.find((r) => r.returnId === back.id);
  if (!refund) return facts;
  // Which part of one refund belongs to which of several products is not known, so no amount is made up for them.
  const amount = back.items.length === 1 ? formatMoney(refund.receivedMinor, order.currency, locale) : null;
  const received =
    refund.receivedOn && amount
      ? t("{amount} on {date}", { amount, date: day(refund.receivedOn) })
      : refund.receivedOn
        ? t("Received {date}", { date: day(refund.receivedOn) })
        : (amount ?? t("Received"));
  // A credit note names the order, not the return. With several returns it could belong to another one.
  const note = order.returns.length === 1 ? order.documents.find((d) => d.kind === "credit_note") : undefined;
  facts.push({
    key: "refund",
    label: "Refund",
    value: refund.status === "rejected" ? t("Rejected") : refund.receivedMinor > 0 ? received : t("Waiting for money"),
    file: note && { href: fileHref(note.id), label: "Open credit note" },
  });
  return facts;
}
