import type { Translate } from "@/i18n/translate";
import { daysBetween, type IsoDate } from "@/lib/dates";
import { formatDay, formatMonth } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import type { ReturnStatus } from "@/features/returns/lifecycle";
import { openAmount } from "@/features/returns/refund";
import type { Order } from "./queries";

export type Tone = "neutral" | "accent" | "transit" | "warning" | "danger";
export type Stage = {
  key: "ordered" | "delivered" | "return" | "refund" | "warranty";
  label: string;
  detail: string;
  /** Share of this stage that lies behind us, 0 to 1. */
  progress: number;
  tone: Tone;
  estimated?: boolean;
};
type Context = { today: IsoDate; locale: string; t: Translate };
/** What the line needs to know. The last block is optional, so an example purchase stays small. */
export type LifelineOrder = Pick<
  Order,
  "status" | "orderedOn" | "deliveredOn" | "returnWindow" | "warranties" | "shipments" | "currency"
> & {
  returns: { id: string; status: ReturnStatus; createdAt: string; items?: { quantity: number }[] }[];
  refunds: (Pick<Order["refunds"][number], "returnId" | "status" | "expectedMinor" | "receivedMinor"> & {
    id?: string;
    receivedOn: IsoDate | null;
  })[];
} & Partial<Pick<Order, "orderedOnKnown" | "openPieces" | "keptOn" | "rights">> & { items?: { quantity: number }[] };

const newest = (order: LifelineOrder) =>
  [...order.returns].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
const sum = (items: { quantity: number }[] = []) => items.reduce((total, i) => total + i.quantity, 0);
/** Products that can still go back, although others are in a return or came back from one. */
const restOpen = (order: LifelineOrder) =>
  (order.openPieces ?? 0) > 0 && !order.keptOn && ["open", "due_soon"].includes(order.returnWindow.state);
const isOver = (status: ReturnStatus) => status === "closed" || status === "rejected";

const clamp = (n: number) => Math.min(1, Math.max(0, n));
const elapsed = (start: IsoDate, end: IsoDate, today: IsoDate) =>
  clamp(daysBetween(start, today) / Math.max(1, daysBetween(start, end)));

/** The life of a purchase as stages. Drawn as the "lifeline" in lists, on the order page and on the landing page. */
export function buildLifeline(order: LifelineOrder, context: Context): Stage[] {
  const { today, t } = context;
  const day = (d: IsoDate) => formatDay(d, context.locale, today);
  const stages: Stage[] = [
    {
      key: "ordered",
      label: t("Ordered"),
      detail: order.orderedOnKnown === false ? t("Date not given") : day(order.orderedOn),
      progress: 1,
      tone: "neutral",
    },
  ];
  if (order.status === "cancelled")
    return [
      ...stages,
      { key: "delivered", label: t("Cancelled"), detail: t("No delivery"), progress: 0, tone: "neutral" },
    ];

  const problem = order.shipments.some((s) => s.status === "problem");
  const expected = order.shipments
    .map((s) => s.estimatedOn)
    .filter((d): d is string => Boolean(d))
    .sort()
    .at(-1);
  if (order.status === "delivered") {
    stages.push({
      key: "delivered",
      label: t("Delivered"),
      detail: order.deliveredOn ? day(order.deliveredOn) : t("Date missing"),
      progress: 1,
      tone: "neutral",
    });
  } else {
    stages.push({
      key: "delivered",
      label: order.status === "shipped" ? t("On the way") : t("Preparing"),
      tone: problem ? "danger" : "transit",
      detail: problem
        ? t("Problem reported")
        : expected
          ? t("Expected {date}", { date: day(expected) })
          : t("No date yet"),
      progress: order.status === "shipped" ? 0.6 : 0.15,
    });
  }

  const latestReturn = newest(order);
  if (latestReturn && !(isOver(latestReturn.status) && restOpen(order))) {
    const sent = latestReturn.status !== "initiated";
    const { deadline, daysLeft } = order.returnWindow;
    const n = sum(latestReturn.items);
    const total = sum(order.items);
    stages.push({
      key: "return",
      label: t("Return"),
      progress: sent ? 1 : 0.4,
      tone: sent ? "neutral" : "warning",
      detail: sent
        ? n > 0 && n < total
          ? t("{n} of {total} sent back", { n, total })
          : t("Sent back")
        : deadline && daysLeft !== null && daysLeft >= 0
          ? t("Send by {date}", { date: day(deadline) })
          : t("Not sent yet"),
      estimated: !sent && order.returnWindow.estimated,
    });
    const refund = order.refunds.find((r) => r.returnId === latestReturn.id);
    if (latestReturn.status === "refunded" || refund?.status === "received")
      stages.push({
        key: "refund",
        label: t("Refund"),
        detail: refund?.receivedOn ? t("Received {date}", { date: day(refund.receivedOn) }) : t("Received"),
        progress: 1,
        tone: "accent",
      });
    else if (latestReturn.status === "rejected")
      stages.push({ key: "refund", label: t("Refund"), detail: t("Rejected"), progress: 1, tone: "danger" });
    else if (latestReturn.status === "closed")
      stages.push({
        key: "refund",
        label: t("Refund"),
        detail: t("Closed without refund"),
        progress: 0,
        tone: "neutral",
      });
    else
      stages.push({
        key: "refund",
        label: t("Refund"),
        detail:
          refund && refund.receivedMinor > 0
            ? t("{amount} still missing", {
                amount: formatMoney(openAmount(refund), order.currency, context.locale),
              })
            : sent
              ? t("Waiting for money")
              : t("After you send it"),
        progress: sent ? 0.5 : 0,
        tone: sent ? "warning" : "neutral",
      });
  } else {
    const w = order.returnWindow;
    const start = order.deliveredOn ?? order.orderedOn;
    if (order.keptOn)
      stages.push({
        key: "return",
        label: t("Return window"),
        detail: t("You are keeping it"),
        progress: 1,
        tone: "neutral",
      });
    else if (w.deadline && w.state === "passed")
      stages.push({
        key: "return",
        label: t("Return window"),
        detail: t("Ended {date}", { date: day(w.deadline) }),
        progress: 1,
        tone: "neutral",
        estimated: w.estimated,
      });
    else if (w.deadline)
      stages.push({
        key: "return",
        label: t("Return window"),
        detail: t("Until {date}", { date: day(w.deadline) }),
        progress: Math.max(0.04, elapsed(start, w.deadline, today)),
        tone: w.state === "due_soon" ? "warning" : "accent",
        estimated: w.estimated,
      });
    else
      stages.push({
        key: "return",
        label: t("Return window"),
        detail: w.state === "waiting" ? t("Starts on delivery") : t("Not known"),
        progress: 0,
        tone: "neutral",
      });
  }

  const refunded = stages.some((s) => s.key === "refund" && s.tone === "accent") && !restOpen(order);
  const saved = [...order.warranties].filter((w) => w.endsOn >= today);
  const rights = order.rights && !order.rights.over ? order.rights : null;
  // Whatever lasts longest is shown, under its own name: rights against the shop are not a guarantee.
  const [running] = [
    ...saved.map((w) => ({ ...w, legal: w.kind === "statutory", estimated: false })),
    ...(rights ? [{ ...rights, legal: true, estimated: true }] : []),
  ].sort((a, b) => b.endsOn.localeCompare(a.endsOn));
  if (running) {
    const date = formatMonth(running.endsOn.slice(0, 7), "short-year", context.locale);
    stages.push({
      key: "warranty",
      label: running.legal ? t("Legal rights") : t("Guarantee"),
      detail: running.estimated ? t("At least until {date}", { date }) : t("Until {date}", { date }),
      progress: Math.max(0.04, elapsed(running.startsOn, running.endsOn, today)),
      tone: "accent",
      estimated: running.estimated,
    });
  } else if (!refunded) {
    const ended = order.warranties.length > 0 || Boolean(order.rights?.over);
    stages.push({
      key: "warranty",
      label: order.rights?.over && !order.warranties.length ? t("Legal rights") : t("Guarantee"),
      detail: ended ? t("Ended") : t("Nothing saved"),
      progress: ended ? 1 : 0,
      tone: "neutral",
    });
  }
  return stages;
}

const endsIn = (days: number, t: Translate) =>
  days === 0
    ? t("Return window ends today")
    : t.count(days, "Return window ends tomorrow", "Return window ends in {n} days");

/** The one thing worth saying about an order in a list. */
export function orderHeadline(order: LifelineOrder, context: Context): { text: string; tone: Tone } {
  const { t } = context;
  const day = (d: IsoDate) => formatDay(d, context.locale, context.today);
  if (order.status === "cancelled") return { text: t("Cancelled"), tone: "neutral" };
  const latest = newest(order);
  const rest = restOpen(order);
  if (latest) {
    const refund = order.refunds.find((r) => r.returnId === latest.id);
    if (latest.status === "initiated") return { text: t("Return not sent yet"), tone: "warning" };
    // A part came back: what is left still has its deadline.
    if (rest && !isOver(latest.status) && (latest.status === "refunded" || order.returnWindow.state === "due_soon"))
      return {
        text: t(
          latest.status === "refunded"
            ? "{n} of {total} refunded, return the rest by {date}"
            : "{n} of {total} sent back, return the rest by {date}",
          { n: sum(latest.items), total: sum(order.items), date: day(order.returnWindow.deadline!) },
        ),
        tone: order.returnWindow.state === "due_soon" ? "warning" : "accent",
      };
    if (latest.status === "refunded") return { text: t("Refunded"), tone: "accent" };
    if (latest.status === "rejected" && !rest) return { text: t("Return rejected"), tone: "danger" };
    if (!isOver(latest.status))
      return {
        text:
          refund && refund.receivedMinor > 0
            ? t("{amount} still missing", {
                amount: formatMoney(openAmount(refund), order.currency, context.locale),
              })
            : t("Waiting for refund"),
        tone: "warning",
      };
  }
  if (order.status !== "delivered") {
    if (order.shipments.some((s) => s.status === "problem")) return { text: t("Delivery problem"), tone: "danger" };
    if (order.shipments.some((s) => s.status === "ready_for_pickup"))
      return { text: t("Ready for pickup"), tone: "warning" };
    const expected = order.shipments
      .map((s) => s.estimatedOn)
      .filter((d): d is string => Boolean(d))
      .sort()
      .at(-1);
    if (order.status === "shipped")
      return { text: expected ? t("Expected {date}", { date: day(expected) }) : t("On the way"), tone: "transit" };
    return { text: t("Ordered"), tone: "neutral" };
  }
  const w = order.returnWindow;
  if (order.keptOn) return { text: t("You are keeping it"), tone: "neutral" };
  if (w.state === "due_soon" && w.daysLeft !== null) return { text: endsIn(w.daysLeft, t), tone: "warning" };
  if (w.state === "open" && w.deadline)
    return { text: t("Return by {date}", { date: day(w.deadline) }), tone: "accent" };
  return {
    text: order.deliveredOn ? t("Delivered {date}", { date: day(order.deliveredOn) }) : t("Delivered"),
    tone: "neutral",
  };
}
