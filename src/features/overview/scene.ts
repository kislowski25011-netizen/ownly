import type { Translate } from "@/i18n/translate";
import type { OverviewAnswer } from "@/features/insights/answer";
import { DOCUMENT_LABELS, type DocumentKind } from "@/features/documents/kinds";
import { orderHeadline, type Tone } from "@/features/orders/lifeline";
import { nextEvent, openRefundOf, valueOfRest, type NextEvent } from "@/features/orders/next-event";
import type { Order } from "@/features/orders/queries";
import { canStillGoBack } from "@/features/returns/pieces";
import { openAmount } from "@/features/returns/refund";
import { netSpend, otherCurrencies, totalSpend, type SpendingOrder } from "@/features/spending/calculations";
import { SHIPMENT_LABELS } from "@/features/tracking/carriers";
import { addDays, daysBetween, monthOf, monthRange, shiftMonth, type IsoDate } from "@/lib/dates";
import { formatDay, formatMonth, formatNear, formatWeekday } from "@/lib/format";
import { formatMoney, type Minor } from "@/lib/money";
import { eventLabel } from "./horizon";

/**
 * What the overview shows, worked out on the server and already in the person's language. The parcels, the list beside
 * them and the figures all come from here, so a number can never differ from what is drawn.
 */
export const VIEWS = ["next", "deliveries", "money", "spending", "documents"] as const;
export type ViewId = (typeof VIEWS)[number];
export const isView = (value: unknown): value is ViewId => VIEWS.includes(value as ViewId);

/** One purchase in one view. */
export type Item = {
  id: string;
  tone: Tone;
  /** Short, stands on the floor beside the parcel. */
  label: string;
  /** The same in full, for the list and for screen readers. */
  spoken: string;
  amount: string | null;
  /** Why this is shown, or where the date comes from. */
  why: string | null;
  /** The station it stands at. Not used on the time line. */
  group?: string;
  time?: {
    start: IsoDate | null;
    end: IsoDate | null;
    /** Days from today. Null when nobody knows the day. */
    at: number | null;
    estimated: boolean;
    kind: NextEvent["kind"];
    /** What it says once the day has passed and nothing was changed. */
    later: string;
    minor: Minor;
    currency: string;
  };
};
export type Group = { id: string; name: string; figure: string | null };
export type Note = { id: string; text: string; detail: string; href: string };
export type View = {
  id: ViewId;
  name: string;
  /** The one figure on the button. */
  figure: string;
  title: string;
  second: string | null;
  items: Item[];
  groups: Group[];
  /** The second list of a view, such as what happened last. */
  notes: { title: string; entries: Note[]; empty: string } | null;
  empty: string;
};
export type Column = {
  id: string;
  label: string;
  spoken: string;
  amount: string;
  minor: Minor;
  /** It has not begun yet. */
  ahead: boolean;
  /** What each purchase cost once the money that came back is taken off. */
  blocks: { id: string; minor: Minor; amount: string; why: string | null }[];
};
export type Period = {
  months: number;
  title: string;
  second: string | null;
  columns: Column[];
  /** Other currencies are named, never converted and never drawn to the same scale. */
  others: string | null;
};
/** What is known about a purchase wherever it stands. */
export type Card = {
  title: string;
  shop: string;
  status: string;
  tone: Tone;
  facts: { name: string; value: string }[];
};
export type Scene = {
  today: IsoDate;
  locale: string;
  currency: string;
  cards: Record<string, Card>;
  views: Record<ViewId, View>;
  periods: Period[];
};

export type RecentDocument = { id: string; title: string; kind: string; createdOn: IsoDate };
type Input = {
  orders: Order[];
  spending: SpendingOrder[];
  documents: RecentDocument[];
  toReview: number;
  answer: Pick<OverviewAnswer, "first" | "second">;
  today: IsoDate;
  locale: string;
  currency: string;
  dayOf: (moment: string) => IsoDate;
  t: Translate;
};

export const PERIODS = [1, 3, 6, 12] as const;
/** How long something stays in a view after it is over. */
const ARRIVED_DAYS = 14;
const MONEY_DAYS = 60;
const INVOICE_DAYS = 180;
const NEWS_DAYS = 30;
const NEWS = 8;

export function buildScene(input: Input): Scene {
  const { orders, spending, today, locale, currency, t } = input;
  const money = (minor: Minor, code = currency) => formatMoney(minor, code, locale);
  const day = (date: IsoDate) => formatDay(date, locale, today);
  const context = { today, locale, t };
  /** One amount per currency, largest first. They are never added up. */
  const sums = (parts: { minor: Minor; currency: string }[]) => {
    const all = new Map<string, Minor>();
    for (const p of parts) if (p.minor > 0) all.set(p.currency, (all.get(p.currency) ?? 0) + p.minor);
    const list = [...all].sort(([a], [b]) => Number(b === currency) - Number(a === currency));
    return list.length
      ? new Intl.ListFormat(t.language, { type: "conjunction" }).format(list.map(([code, minor]) => money(minor, code)))
      : null;
  };

  const cards: Scene["cards"] = {};
  for (const o of orders) {
    const { text, tone } = orderHeadline(o, context);
    cards[o.id] = {
      title: o.title,
      shop: o.retailer.name,
      status: text,
      tone,
      facts: [
        { name: t("Paid"), value: money(o.totalMinor, o.currency) },
        { name: t("Ordered"), value: o.orderedOnKnown ? day(o.orderedOn) : t("Date not given") },
        ...(o.status === "delivered"
          ? [{ name: t("Delivered"), value: o.deliveredOn ? day(o.deliveredOn) : t("Date missing") }]
          : []),
      ],
    };
  }
  for (const o of spending)
    cards[o.id] ??= {
      title: o.retailer,
      shop: o.retailer,
      status: o.status === "cancelled" ? t("Cancelled") : "",
      tone: "neutral",
      facts: [
        { name: t("Paid"), value: money(o.totalMinor, o.currency) },
        { name: t("Ordered"), value: o.orderedOnKnown === false ? t("Date not given") : day(o.orderedOn) },
      ],
    };

  return {
    today,
    locale,
    currency,
    cards,
    views: {
      next: nextView(),
      deliveries: deliveriesView(),
      money: moneyView(),
      spending: spendingView(),
      documents: documentsView(),
    },
    periods: PERIODS.map(period),
  };

  function why(o: Order, event: NextEvent): string | null {
    if (event.kind === "window")
      return event.end ? o.returnWindow.explanation : t("Enter the return date in the order, then it stands here.");
    if (event.kind === "money")
      return event.start
        ? t("Our estimate: 14 days after you sent it on {date}. The shop did not name a day.", {
            date: day(event.start),
          })
        : t("The day you sent it is missing, so no date can be worked out.");
    if (event.kind === "parcel") {
      if (!event.end) return t("Neither you nor the carrier has given a date yet.");
      return o.shipments.some((s) => s.statusSource === "carrier" && s.estimatedOn === event.end)
        ? t("This date comes from the carrier.")
        : t("You entered this date.");
    }
    if (!event.end) return t("No deadline is known for this return.");
    return event.estimated ? t("The deadline is estimated.") : t("The deadline is known.");
  }

  function nextView(): View {
    const later = {
      window: t("Return window over"),
      money: t("Money should be there"),
      parcel: t("Should have arrived"),
      send: t("Too late to send"),
      declare: t("Too late to withdraw"),
    };
    const items = orders
      .flatMap((o): Item[] => {
        const event = nextEvent(o, today);
        if (!event) return [];
        const minor =
          event.kind === "window"
            ? valueOfRest(o)
            : event.kind === "money"
              ? openRefundOf(o, event.returnId!)
              : o.totalMinor;
        const { spoken } = eventLabel(event, context);
        return [
          {
            id: o.id,
            tone: event.tone,
            label: event.end ? formatNear(event.end, locale, today) : t("no date"),
            spoken,
            amount: minor > 0 ? money(minor, o.currency) : null,
            why: why(o, event),
            time: {
              start: event.start,
              end: event.end,
              at: event.end ? daysBetween(today, event.end) : null,
              estimated: event.estimated,
              kind: event.kind,
              later: later[event.kind],
              minor,
              currency: o.currency,
            },
          },
        ];
      })
      .sort((a, b) => (a.time!.at ?? 9999) - (b.time!.at ?? 9999));
    return {
      id: "next",
      name: t("Up next"),
      figure: items.length ? t.count(items.length, "1 open", "{n} open") : t("nothing open"),
      title: input.answer.first,
      second: input.answer.second,
      items,
      groups: [],
      notes: { title: t("What happened"), entries: news(), empty: t("Nothing has changed in the last 30 days.") },
      empty: t("Nothing has a deadline right now."),
    };
  }

  /** Only what someone entered or a carrier reported, newest first. */
  function news(): Note[] {
    const entries: (Note & { on: IsoDate })[] = [];
    for (const o of orders) {
      const add = (id: string, on: IsoDate | null, text: string) =>
        on &&
        on <= today &&
        daysBetween(on, today) <= NEWS_DAYS &&
        entries.push({
          id: `${o.id}-${id}`,
          on,
          text: `${o.title}: ${text}`,
          detail: `${o.retailer.name}, ${day(on)}`,
          href: `/orders/${o.id}`,
        });
      if (o.orderedOnKnown) add("ordered", o.orderedOn, t("Ordered"));
      add("delivered", o.deliveredOn, t("Delivered"));
      for (const s of o.shipments) {
        const [last] = s.events;
        if (last && last.status !== "delivered")
          add(`parcel-${s.id}`, input.dayOf(last.at), t(SHIPMENT_LABELS[last.status]));
      }
      for (const r of o.returns) {
        add(`declared-${r.id}`, r.declaredOn, t("Withdrawal declared"));
        add(`sent-${r.id}`, r.shippedOn, t("Sent back"));
      }
      for (const r of o.refunds)
        if (r.receivedMinor > 0)
          add(`money-${r.id}`, r.receivedOn, t("{amount} came back", { amount: money(r.receivedMinor, o.currency) }));
    }
    return entries
      .sort((a, b) => b.on.localeCompare(a.on))
      .slice(0, NEWS)
      .map(({ id, text, detail, href }) => ({ id, text, detail, href }));
  }

  function deliveriesView(): View {
    const items = orders.flatMap((o): Item[] => {
      const { text, tone } = orderHeadline(o, context);
      const amount = money(o.totalMinor, o.currency);
      if (o.status === "delivered") {
        if (!o.deliveredOn || daysBetween(o.deliveredOn, today) > ARRIVED_DAYS) return [];
        const spoken = t("Delivered {date}", { date: day(o.deliveredOn) });
        return [{ id: o.id, tone: "accent", label: day(o.deliveredOn), spoken, amount, why: null, group: "arrived" }];
      }
      const event = nextEvent(o, today)!;
      const states = o.shipments.map((s) => s.status);
      const near = states.some((s) => s === "out_for_delivery" || s === "ready_for_pickup");
      const moving = o.status === "shipped" || states.some((s) => s !== "announced");
      const problem = states.includes("problem");
      return [
        {
          id: o.id,
          tone: problem ? "danger" : tone === "neutral" ? "transit" : tone,
          label: problem ? t("Problem") : event.end ? formatNear(event.end, locale, today) : t("no date"),
          spoken: text,
          amount,
          why: why(o, event),
          group: near ? "near" : moving ? "moving" : "ordered",
        },
      ];
    });
    const open = items.filter((i) => i.group !== "arrived");
    const dates = orders.flatMap((o) => {
      const event = open.some((i) => i.id === o.id) && nextEvent(o, today);
      return event && event.end && event.end >= today ? [event.end] : [];
    });
    const [next] = dates.sort();
    return {
      id: "deliveries",
      name: t("Deliveries"),
      figure: t("{n} on the way", { n: open.length }),
      title: open.length
        ? t.count(open.length, "1 delivery is still to come.", "{n} deliveries are still to come.")
        : t("No delivery is on its way."),
      second: next
        ? t("The next one is due {date}.", { date: formatWeekday(next, locale, today) })
        : open.length
          ? t("No date is known yet.")
          : null,
      items,
      groups: groupsOf(items, [
        ["ordered", t("Ordered")],
        ["moving", t("On the way")],
        ["near", t("Today or ready for pickup")],
        ["arrived", t("Arrived in the last 14 days")],
      ]),
      notes: null,
      empty: t("Orders that have not arrived stand here."),
    };
  }

  function moneyView(): View {
    const parts: Record<string, { minor: Minor; currency: string }[]> = {};
    const items = orders.flatMap((o): Item[] => {
      const put = (group: string, tone: Tone, minor: Minor, spoken: string, reason: string | null): Item[] => {
        (parts[group] ??= []).push({ minor, currency: o.currency });
        const amount = minor > 0 ? money(minor, o.currency) : null;
        return [{ id: o.id, tone, label: amount ?? t("amount open"), spoken, amount, why: reason, group }];
      };
      if (o.status !== "delivered") return [];
      const open = o.refunds.reduce((sum, r) => sum + openAmount(r), 0);
      const event = nextEvent(o, today);
      const waiting = o.returns.some((r) => ["shipped", "received", "refund_pending"].includes(r.status));
      const text = event ? eventLabel(event, context).spoken : orderHeadline(o, context).text;
      if (o.returns.some((r) => r.status === "initiated"))
        return put("send", event?.tone ?? "warning", open || valueOfRest(o), text, event && why(o, event));
      if (waiting && (open > 0 || event?.kind === "money"))
        return put("missing", event?.tone ?? "transit", open, text, event && why(o, event));
      if (canStillGoBack(o)) return put("open", event?.tone ?? "accent", valueOfRest(o), text, event && why(o, event));
      const back = o.refunds.filter((r) => r.receivedOn && daysBetween(r.receivedOn, today) <= MONEY_DAYS);
      if (!back.length) return [];
      const last = back.map((r) => r.receivedOn!).sort().at(-1)!; // prettier-ignore
      return put(
        "back",
        "neutral",
        back.reduce((sum, r) => sum + r.receivedMinor, 0),
        t("Refunded {date}", { date: day(last) }),
        null,
      );
    });
    const sum = (group: string) => sums(parts[group] ?? []);
    const [missing, open] = [sum("missing"), sum("open")];
    const waits = items.some((i) => i.group === "missing");
    return {
      id: "money",
      name: t("Returns and money"),
      figure: missing ? t("{amount} missing", { amount: missing }) : waits ? t("money missing") : t("nothing missing"),
      title: missing
        ? t("{amount} still has to come back to you.", { amount: missing })
        : waits
          ? t("Money still has to come back to you.")
          : t("No money is missing."),
      second: open ? t("You can still return purchases worth {amount}.", { amount: open }) : null,
      items,
      groups: groupsOf(items, [
        ["open", t("Can still go back"), sum("open")],
        ["send", t("Not sent yet"), sum("send")],
        ["missing", t("Money missing"), sum("missing")],
        ["back", t("Money is back"), sum("back")],
      ]),
      notes: null,
      empty: t("Purchases you can return and money you wait for stand here."),
    };
  }

  function documentsView(): View {
    const items = orders.flatMap((o): Item[] => {
      if (o.status !== "delivered") return [];
      if (daysBetween(o.deliveredOn ?? o.orderedOn, today) > INVOICE_DAYS) return [];
      const has = o.documents.some((d) => d.kind === "invoice");
      const spoken = has ? t("Invoice saved") : t("Invoice missing");
      return [
        {
          id: o.id,
          tone: has ? "accent" : "neutral",
          label: o.retailer.name,
          spoken,
          amount: money(o.totalMinor, o.currency),
          why: has ? null : t("An invoice helps when something breaks or goes back."),
          group: has ? "there" : "gone",
        },
      ];
    });
    const gone = items.filter((i) => i.group === "gone").length;
    return {
      id: "documents",
      name: t("Documents"),
      figure: gone
        ? t.count(gone, "1 invoice missing", "{n} invoices missing")
        : items.length
          ? t("all there")
          : t("none yet"),
      title: gone
        ? t.count(gone, "The invoice for 1 purchase is missing.", "The invoices for {n} purchases are missing.")
        : items.length
          ? t("You have every invoice.")
          : t("No invoice is needed yet."),
      second: input.toReview
        ? t.count(input.toReview, "1 document waits for your check.", "{n} documents wait for your check.")
        : null,
      items,
      groups: groupsOf(items, [
        ["gone", t("Invoice missing")],
        ["there", t("Invoice saved")],
      ]),
      notes: {
        title: t("Recently added"),
        entries: input.documents.map((d) => ({
          id: d.id,
          text: d.title,
          detail: `${t(DOCUMENT_LABELS[d.kind as DocumentKind] ?? DOCUMENT_LABELS.other)}, ${day(d.createdOn)}`,
          href: `/documents/${d.id}`,
        })),
        empty: t("You have not added a document yet."),
      },
      empty: t("Delivered purchases from the last six months stand here."),
    };
  }

  function spendingView(): View {
    const month = monthOf(today);
    const total = money(totalSpend(spending, monthRange(month), currency));
    return {
      id: "spending",
      name: t("Spending"),
      figure: t("{amount} in {month}", { amount: total, month: formatMonth(month, "name", locale) }),
      title: "",
      second: null,
      items: [],
      groups: [],
      notes: null,
      empty: t("Nothing was bought in this period."),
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
            const text = t("{from} to {to}", { from: day(a), to: day(b) });
            return { id: a, start: a, end: b, label: `${from + 1}.–${Number(b.slice(8))}.`, spoken: text };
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
    const columns = parts.map((p): Column => {
      const minor = totalSpend(spending, p, currency);
      return {
        id: p.id,
        label: p.label,
        spoken: p.spoken,
        amount: money(minor),
        minor,
        ahead: p.start > today,
        blocks: spending
          .filter((o) => o.currency === currency && o.orderedOn >= p.start && o.orderedOn <= p.end && netSpend(o) > 0)
          .map((o) => ({
            id: o.id,
            minor: netSpend(o),
            amount: money(netSpend(o)),
            why:
              o.refundedMinor > 0
                ? t("{amount} that came back is already taken off.", { amount: money(o.refundedMinor) })
                : null,
          }))
          .sort((a, b) => b.minor - a.minor),
      };
    });
    const total = money(totalSpend(spending, range, currency));
    const inside = spending.filter((o) => o.orderedOn >= start && o.orderedOn <= range.end && o.status !== "cancelled");
    const back = inside
      .filter((o) => o.currency === currency)
      .reduce((sum, o) => sum + Math.min(o.totalMinor, o.refundedMinor), 0);
    const others = otherCurrencies(spending, range, currency);
    return {
      months,
      title:
        months === 1
          ? t("You spent {amount} in {month}.", { amount: total, month: formatMonth(last, "name", locale) })
          : t("You spent {amount} in {n} months.", { amount: total, n: months }),
      second: back > 0 ? t("{amount} that came back is already taken off.", { amount: money(back) }) : null,
      columns,
      others: others.length
        ? t("Not included: {amounts}", { amounts: others.map((o) => money(o.minor, o.currency)).join(", ") })
        : null,
    };
  }

  function groupsOf(items: Item[], names: [id: string, name: string, figure?: string | null][]): Group[] {
    return names.map(([id, name, figure]) => ({
      id,
      name,
      figure:
        figure ??
        (figure === undefined || !items.some((i) => i.group === id)
          ? String(items.filter((i) => i.group === id).length)
          : null),
    }));
  }
}

/** One made-up purchase for an account without any. It is announced as an example wherever it is shown. */
export function exampleScene(
  row: {
    id: string;
    name: string;
    shop: string;
    start: IsoDate | null;
    end: IsoDate | null;
    tone: Tone;
    spoken: string;
  },
  { today, locale, currency }: { today: IsoDate; locale: string; currency: string },
) {
  const card: Card = { title: row.name, shop: row.shop, status: "", tone: row.tone, facts: [] };
  const item: Item = {
    id: row.id,
    tone: row.tone,
    label: row.end ? formatNear(row.end, locale, today) : "",
    spoken: row.spoken,
    amount: null,
    why: null,
    time: {
      start: row.start,
      end: row.end,
      at: row.end ? daysBetween(today, row.end) : null,
      estimated: true,
      kind: "window",
      later: "",
      minor: 0,
      currency,
    },
  };
  const empty = { name: "", figure: "", title: "", second: null, items: [], groups: [], notes: null, empty: "" };
  const view: View = { ...empty, id: "next", items: [item] };
  const views = Object.fromEntries(VIEWS.map((id) => [id, { ...empty, id }])) as unknown as Scene["views"];
  return {
    view,
    scene: {
      today,
      locale,
      currency,
      cards: { [row.id]: card },
      views: { ...views, next: view },
      periods: [],
    } satisfies Scene,
  };
}
