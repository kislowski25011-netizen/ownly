import type { Translate } from "@/i18n/translate";
import {
  nextEvent,
  openRefundOf,
  returnEvent,
  valueOfRest,
  type EventOrder,
  type NextEvent,
} from "@/features/orders/next-event";
import type { Order } from "@/features/orders/queries";
import { RETURN_LABELS } from "@/features/returns/lifecycle";
import { openAmount } from "@/features/returns/refund";
import type { HorizonRow } from "@/components/ui/horizon";
import type { OverviewAnswer } from "@/features/insights/answer";
import type { Notice } from "@/features/insights/insights";
import type { IsoDate } from "@/lib/dates";
import { formatNear, formatWeekday } from "@/lib/format";
import { formatMoney } from "@/lib/money";

export type HorizonContext = { today: IsoDate; locale: string; t: Translate };
type HorizonOrder = EventOrder &
  Pick<Order, "id" | "title" | "currency" | "totalMinor"> & {
    retailer: { name: string };
  };

/** What a line says at its end, short for the eye and in full for a screen reader. */
export function eventLabel(event: NextEvent, { today, locale, t }: HorizonContext) {
  const { kind, end } = event;
  if (!end) {
    const text = {
      declare: "Not sent yet",
      send: "Not sent yet",
      money: "Waiting for money",
      parcel: "No delivery date yet",
      window: "Date not known",
    } as const;
    return { label: t(text[kind]), spoken: t(text[kind]) };
  }
  const late = end < today;
  const key = {
    declare: "Withdraw by {date}",
    send: late ? "Return window ended {date}" : "Send back by {date}",
    money: late ? "Money expected since {date}" : "Money expected by {date}",
    parcel: late ? "Parcel was due {date}" : "Parcel due {date}",
    window: "Return by {date}",
  } as const;
  const spoken = t(key[kind], { date: formatWeekday(end, locale, today) });
  return {
    label: t(key[kind], { date: formatNear(end, locale, today) }),
    spoken: event.estimated ? t("{text}, estimated", { text: spoken }) : spoken,
  };
}

function toRow(
  event: NextEvent,
  about: {
    id: string;
    href: string;
    orderId?: string;
    name: string;
    shop: string;
    minor: number | null;
    currency: string;
  },
  context: HorizonContext,
): HorizonRow {
  const { minor, currency, ...rest } = about;
  return {
    ...rest,
    ...eventLabel(event, context),
    amount: minor ? formatMoney(minor, currency, context.locale) : null,
    start: event.start,
    end: event.end,
    estimated: event.estimated,
    tone: event.tone,
  };
}

const byEnd = (a: HorizonRow, b: HorizonRow) => (a.end ?? "9999").localeCompare(b.end ?? "9999");

/** One row per purchase with the one dated thing that comes next. */
export function orderRows(orders: HorizonOrder[], context: HorizonContext): HorizonRow[] {
  return orders
    .flatMap((o) => {
      const event = nextEvent(o, context.today);
      if (!event) return [];
      const minor =
        event.kind === "window"
          ? valueOfRest(o)
          : event.kind === "money"
            ? openRefundOf(o, event.returnId!)
            : o.totalMinor;
      return [
        toRow(
          event,
          {
            id: o.id,
            href: `/orders/${o.id}`,
            orderId: o.id,
            name: o.title,
            shop: o.retailer.name,
            minor,
            currency: o.currency,
          },
          context,
        ),
      ];
    })
    .sort(byEnd);
}

type ReturnRow = Parameters<typeof returnEvent>[0] & {
  items: { name: string; quantity: number }[];
  refund: { status: string; expectedMinor: number; receivedMinor: number } | null;
  order: { id: string; currency: string; retailer: string };
};
/** Open returns, each on its own line: a purchase can have more than one. */
export function returnRows(returns: ReturnRow[], orders: HorizonOrder[], context: HorizonContext): HorizonRow[] {
  return returns
    .flatMap((r) => {
      const order = orders.find((o) => o.id === r.order.id);
      const refund = r.refund && { ...r.refund, returnId: r.id };
      const event = returnEvent(
        r,
        refund as Order["refunds"][number] | null,
        order ?? {
          deliveredOn: null,
          withdrawalUntil: null,
          returnWindow: {
            state: "unknown",
            deadline: null,
            daysLeft: null,
            basis: "unknown",
            estimated: true,
            explanation: "",
          },
        },
        context.today,
      );
      if (!event) return [];
      return [
        toRow(
          event,
          {
            id: r.id,
            href: `/returns/${r.id}`,
            name: r.items.map((i) => i.name).join(", "),
            shop:
              r.status === "received" || r.status === "refund_pending"
                ? `${r.order.retailer}, ${context.t(RETURN_LABELS[r.status])}`
                : r.order.retailer,
            minor: openAmount(r.refund),
            currency: r.order.currency,
          },
          context,
        ),
      ];
    })
    .sort(byEnd);
}

/** What a line on the horizon already tells. Other notices need words of their own. */
const DRAWN: readonly Notice["topic"][] = ["window", "refund", "declare", "send", "late_parcel"];

/** What is waiting and cannot be seen on a line: questions about a delivery, documents, a budget. */
export function waitingWithoutParcel(answer: Pick<OverviewAnswer, "rest">, rows: HorizonRow[]) {
  const standing = new Set(rows.map((r) => r.id));
  return answer.rest
    .filter((n) => !(DRAWN.includes(n.topic) && n.orderId && standing.has(n.orderId)))
    .map((n) => ({ id: n.key, text: n.title, href: n.href }));
}
