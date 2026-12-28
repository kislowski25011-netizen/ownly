import type { Translate } from "@/i18n/translate";
import { orderHeadline } from "@/features/orders/lifeline";
import { nextEvent, valueOfRest } from "@/features/orders/next-event";
import type { Order } from "@/features/orders/queries";
import { canStillGoBack } from "@/features/returns/pieces";
import { openAmount } from "@/features/returns/refund";
import { otherCurrencies, totalSpend, type SpendingOrder } from "@/features/spending/calculations";
import { eventText } from "@/features/tracking/carriers";
import { addDays, daysBetween, monthOf, monthRange, shiftMonth, type IsoDate } from "@/lib/dates";
import { formatDay, formatMonth, formatWeekday } from "@/lib/format";
import { formatMoney, type Minor } from "@/lib/money";
import { eventLabel } from "./horizon";

/** One of the large figures, with the sentence that says what it stands for. */
export type Figure = { figure: string; text: string; more: string | null };
export type Column = { id: string; label: string; spoken: string; amount: string; share: number };
export type Period = {
  months: number;
  name: string;
  total: string;
  columns: Column[];
  /** Money that came back, and other currencies. They are named, never converted and never added. */
  notes: string[];
};
export type Line = { text: string; detail: string; href: string };
export type Glance = {
  deliveries: Figure;
  money: Figure;
  periods: Period[];
  /** The last thing that someone entered or a carrier reported. */
  latest: Line | null;
  documents: Line;
};

type Input = {
  orders: Order[];
  spending: SpendingOrder[];
  /** The document that was added last. */
  document: { id: string; title: string; createdOn: IsoDate } | null;
  today: IsoDate;
  locale: string;
  currency: string;
  dayOf: (moment: string) => IsoDate;
  t: Translate;
};

export const PERIODS = [1, 3, 6, 12] as const;
const INVOICE_DAYS = 180;
const NEWS_DAYS = 30;

/** The figures of the overview, worked out on the server and already in the person's language. */
export function buildGlance({ orders, spending, document, today, locale, currency, dayOf, t }: Input): Glance {
  const money = (minor: Minor, code = currency) => formatMoney(minor, code, locale);
  const day = (date: IsoDate) => formatDay(date, locale, today);
  const context = { today, locale, t };
  return {
    deliveries: deliveries(),
    money: missingMoney(),
    periods: PERIODS.map(period),
    latest: latest(),
    documents: documents(),
  };

  /** One amount per currency, the person's own first. They are never added up. */
  function sums(parts: { minor: Minor; currency: string }[]) {
    const all = new Map<string, Minor>();
    for (const p of parts) if (p.minor > 0) all.set(p.currency, (all.get(p.currency) ?? 0) + p.minor);
    const list = [...all].sort(([a], [b]) => Number(b === currency) - Number(a === currency));
    return list.length
      ? new Intl.ListFormat(t.language, { type: "conjunction" }).format(list.map(([code, minor]) => money(minor, code)))
      : null;
  }

  function deliveries(): Figure {
    const open = orders.filter((o) => o.status !== "delivered" && o.status !== "cancelled");
    const [next] = open
      .flatMap((o) => {
        const event = nextEvent(o, today);
        return event?.kind === "parcel" && event.end && event.end >= today ? [event.end] : [];
      })
      .sort();
    const [only] = open;
    return {
      figure: String(open.length),
      text: !only
        ? t("No delivery is on its way.")
        : next
          ? t("The next one is due {date}.", { date: formatWeekday(next, locale, today) })
          : t("No date is known yet."),
      more: open.length === 1 ? `${only!.title}: ${orderHeadline(only!, context).text}` : null,
    };
  }

  function missingMoney(): Figure {
    const waiting = orders.flatMap((o) => {
      const sent = o.returns.some((r) => ["shipped", "received", "refund_pending"].includes(r.status));
      const minor = o.refunds.reduce((sum, r) => sum + openAmount(r), 0);
      const event = nextEvent(o, today);
      return sent && (minor > 0 || event?.kind === "money") ? [{ order: o, minor, currency: o.currency, event }] : [];
    });
    const open = sums(orders.filter(canStillGoBack).map((o) => ({ minor: valueOfRest(o), currency: o.currency })));
    const [only] = waiting;
    return {
      figure: sums(waiting) ?? (only ? t("Amount open") : t("Nothing open")),
      text: !only
        ? t("No money is missing.")
        : waiting.length > 1
          ? t("From {n} returns.", { n: waiting.length })
          : `${only.order.retailer.name}: ${
              only.event?.kind === "money" ? eventLabel(only.event, context).label : orderHeadline(only.order, context).text // prettier-ignore
            }`,
      more:
        only?.event?.kind === "money" && only.event.end && only.event.estimated && waiting.length === 1
          ? t("Estimated: 14 days after you sent it.")
          : open
            ? t("You can still return purchases worth {amount}.", { amount: open })
            : null,
    };
  }

  function latest(): Line | null {
    const entries: (Line & { on: IsoDate })[] = [];
    for (const o of orders) {
      const add = (on: IsoDate | null, text: string) => {
        if (on && on <= today && daysBetween(on, today) <= NEWS_DAYS)
          entries.push({ on, text: `${o.title}: ${text}`, detail: day(on), href: `/orders/${o.id}` });
      };
      for (const r of o.refunds)
        if (r.receivedMinor > 0)
          add(r.receivedOn, t("{amount} came back", { amount: money(r.receivedMinor, o.currency) }));
      for (const r of o.returns) {
        add(r.shippedOn, t("Sent back"));
        add(r.declaredOn, t("Withdrawal declared"));
      }
      add(o.deliveredOn, t("Delivered"));
      for (const s of o.shipments) {
        const [last] = s.events;
        if (last && last.status !== "delivered") add(dayOf(last.at), eventText(t, { ...last, description: null }));
      }
      if (o.orderedOnKnown) add(o.orderedOn, t("Ordered"));
    }
    const [first] = entries.sort((a, b) => b.on.localeCompare(a.on));
    return first ? { text: first.text, detail: first.detail, href: first.href } : null;
  }

  function documents(): Line {
    const missing = orders.filter(
      (o) =>
        o.status === "delivered" &&
        daysBetween(o.deliveredOn ?? o.orderedOn, today) <= INVOICE_DAYS &&
        !o.documents.some((d) => d.kind === "invoice"),
    ).length;
    return {
      text: missing
        ? t.count(missing, "1 invoice missing", "{n} invoices missing")
        : document
          ? t("You have every invoice.")
          : t("No document yet"),
      detail: document ? t("last added {date}: {title}", { date: day(document.createdOn), title: document.title }) : "",
      href: "/documents",
    };
  }

  /** Whole calendar months up to this one. A single month is split into weeks. */
  function period(months: number): Period {
    const last = monthOf(today);
    const start = monthRange(shiftMonth(last, 1 - months)).start;
    const range = { start, end: monthRange(last).end };
    const parts =
      months === 1
        ? [0, 7, 14, 21].map((from, i) => {
            const a = addDays(start, from);
            const b = i === 3 ? range.end : addDays(a, 6);
            const spoken = t("{from} to {to}", { from: day(a), to: day(b) });
            return { id: a, start: a, end: b, label: `${from + 1}.–${Number(b.slice(8))}.`, spoken };
          })
        : Array.from({ length: months }, (_, i) => {
            const id = shiftMonth(last, i + 1 - months);
            return {
              id,
              ...monthRange(id),
              label: formatMonth(id, "short", locale).replace(".", ""),
              spoken: formatMonth(id, "long", locale),
            };
          });
    const values = parts.map((p) => totalSpend(spending, p, currency));
    const most = Math.max(1, ...values);
    const back = spending
      .filter((o) => o.orderedOn >= start && o.orderedOn <= range.end && o.status !== "cancelled")
      .filter((o) => o.currency === currency)
      .reduce((sum, o) => sum + Math.min(o.totalMinor, o.refundedMinor), 0);
    const others = otherCurrencies(spending, range, currency);
    return {
      months,
      name: months === 1 ? formatMonth(last, "name", locale) : t("{n} months", { n: months }),
      total: money(totalSpend(spending, range, currency)),
      columns: parts.map(({ id, label, spoken }, i) => ({
        id,
        label,
        spoken,
        amount: money(values[i]!),
        share: values[i]! / most,
      })),
      notes: [
        back > 0 && t("{amount} that came back is already taken off.", { amount: money(back) }),
        others.length > 0 &&
          t("Not included: {amounts}", { amounts: others.map((o) => money(o.minor, o.currency)).join(", ") }),
      ].filter((note) => note !== false),
    };
  }
}
