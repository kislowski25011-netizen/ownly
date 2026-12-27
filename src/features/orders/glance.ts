import type { PlainMessage, Translate } from "@/i18n/translate";
import { formatMoney } from "@/lib/money";
import type { Stage, Tone } from "./lifeline";
import type { Order } from "./queries";

export type Glance = {
  key: "invoice" | "delivery" | "return" | "refund";
  label: PlainMessage;
  value: string;
  /** Why there is nothing to open, or what stands behind the value. */
  note?: string;
  tone: Tone;
  open?: { href: string; label: PlainMessage; newTab?: boolean };
};
type GlanceOrder = Pick<Order, "id" | "status" | "currency"> & {
  documents: Pick<Order["documents"][number], "id" | "title" | "kind">[];
  returns: Pick<Order["returns"][number], "id" | "createdAt">[];
  refunds: Pick<Order["refunds"][number], "receivedMinor">[];
  shipments: unknown[];
};

export const invoiceOf = <T extends { kind: string }>(order: { documents: T[] }) =>
  order.documents.find((d) => d.kind === "invoice");
export const fileHref = (documentId: string) => `/api/documents/${documentId}/file`;

/**
 * Invoice, delivery, return and money of one purchase, each with the place where it goes on. The words come from the
 * timeline, so the two can never disagree. What is not there says so instead of offering a button that leads nowhere.
 */
export function orderGlance(
  order: GlanceOrder,
  stages: Pick<Stage, "key" | "label" | "detail" | "tone" | "estimated">[],
  { t, locale }: { t: Translate; locale: string },
): Glance[] {
  const stage = (key: Stage["key"]) => stages.find((s) => s.key === key);
  const invoice = invoiceOf(order);
  const delivery = stage("delivered");
  const back = stage("return");
  const refund = stage("refund");
  const cancelled = order.status === "cancelled";
  const [latest] = [...order.returns].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const received = order.refunds.reduce((sum, r) => sum + r.receivedMinor, 0);
  return [
    invoice
      ? {
          key: "invoice",
          label: "Invoice",
          value: t("Saved"),
          note: invoice.title,
          tone: "neutral",
          open: { href: fileHref(invoice.id), label: "Open invoice", newTab: true },
        }
      : { key: "invoice", label: "Invoice", value: t("Not saved yet"), tone: "neutral" },
    {
      key: "delivery",
      label: "Delivery",
      value: cancelled ? t("No delivery") : (delivery?.label ?? t("Not known")),
      note: cancelled ? undefined : delivery?.detail,
      tone: cancelled ? "neutral" : (delivery?.tone ?? "neutral"),
      open: cancelled
        ? undefined
        : { href: "#delivery", label: order.shipments.length ? "Go to delivery" : "Add tracking number" },
    },
    {
      key: "return",
      label: "Return",
      value: cancelled ? t("Not needed") : (back?.detail ?? t("Not known")),
      note: back?.estimated ? t("Estimated") : undefined,
      tone: back?.tone ?? "neutral",
      open: latest
        ? { href: `/returns/${latest.id}`, label: "Open return" }
        : cancelled
          ? undefined
          : { href: "#return-window", label: "Return information" },
    },
    {
      key: "refund",
      label: "Refund",
      value: refund
        ? refund.detail
        : received > 0
          ? t("{amount} received", { amount: formatMoney(received, order.currency, locale) })
          : t("Nothing open"),
      note: refund || received > 0 ? undefined : t("There is no return for this order."),
      tone: refund?.tone ?? (received > 0 ? "accent" : "neutral"),
      open: refund && latest ? { href: `/returns/${latest.id}`, label: "Go to refund" } : undefined,
    },
  ];
}
