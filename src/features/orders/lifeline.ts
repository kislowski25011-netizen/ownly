import type { Translate } from "@/i18n/translate";
import { daysBetween, type IsoDate } from "@/lib/dates";
import { formatDay, formatMonth } from "@/lib/format";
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
export type LifelineOrder = Pick<
  Order,
  | "status"
  | "orderedOn"
  | "deliveredOn"
  | "returnWindow"
  | "returns"
  | "refunds"
  | "warranties"
  | "shipments"
  | "currency"
>;

const clamp = (n: number) => Math.min(1, Math.max(0, n));
const elapsed = (start: IsoDate, end: IsoDate, today: IsoDate) =>
  clamp(daysBetween(start, today) / Math.max(1, daysBetween(start, end)));

/** The life of a purchase as stages. Drawn as the "lifeline" in lists, on the order page and on the landing page. */
export function buildLifeline(order: LifelineOrder, context: Context): Stage[] {
  const { today, t } = context;
  const day = (d: IsoDate) => formatDay(d, context.locale);
  const stages: Stage[] = [
    { key: "ordered", label: t("Ordered"), detail: day(order.orderedOn), progress: 1, tone: "neutral" },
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

  const latestReturn = [...order.returns].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  if (latestReturn) {
    const sent = latestReturn.status !== "initiated";
    const { deadline, daysLeft } = order.returnWindow;
    stages.push({
      key: "return",
      label: t("Return"),
      progress: sent ? 1 : 0.4,
      tone: sent ? "neutral" : "warning",
      detail: sent
        ? t("Sent back")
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
        detail: sent ? t("Waiting for money") : t("After you send it"),
        progress: sent ? 0.5 : 0,
        tone: sent ? "warning" : "neutral",
      });
  } else {
    const w = order.returnWindow;
    const start = order.deliveredOn ?? order.orderedOn;
    if (w.deadline && w.state === "passed")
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

  const refunded = stages.some((s) => s.key === "refund" && s.tone === "accent");
  const running = [...order.warranties]
    .filter((w) => w.endsOn >= today)
    .sort((a, b) => b.endsOn.localeCompare(a.endsOn))[0];
  if (running)
    stages.push({
      key: "warranty",
      label: t("Warranty"),
      detail: t("Until {date}", { date: formatMonth(running.endsOn.slice(0, 7), "short-year", context.locale) }),
      progress: Math.max(0.04, elapsed(running.startsOn, running.endsOn, today)),
      tone: "accent",
    });
  else if (!refunded)
    stages.push({
      key: "warranty",
      label: t("Warranty"),
      detail: order.warranties.length ? t("Ended") : t("Nothing saved"),
      progress: order.warranties.length ? 1 : 0,
      tone: "neutral",
    });
  return stages;
}

const endsIn = (days: number, t: Translate) =>
  days === 0
    ? t("Return window ends today")
    : t.count(days, "Return window ends tomorrow", "Return window ends in {n} days");

/** The one thing worth saying about an order in a list. */
export function orderHeadline(order: LifelineOrder, context: Context): { text: string; tone: Tone } {
  const { t } = context;
  const day = (d: IsoDate) => formatDay(d, context.locale);
  if (order.status === "cancelled") return { text: t("Cancelled"), tone: "neutral" };
  const latest = [...order.returns].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  if (latest) {
    if (latest.status === "initiated") return { text: t("Return not sent yet"), tone: "warning" };
    if (latest.status === "refunded") return { text: t("Refunded"), tone: "accent" };
    if (latest.status === "rejected") return { text: t("Return rejected"), tone: "danger" };
    if (latest.status !== "closed") return { text: t("Waiting for refund"), tone: "warning" };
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
  if (w.state === "due_soon" && w.daysLeft !== null) return { text: endsIn(w.daysLeft, t), tone: "warning" };
  if (w.state === "open" && w.deadline)
    return { text: t("Return until {date}", { date: day(w.deadline) }), tone: "accent" };
  return {
    text: order.deliveredOn ? t("Delivered {date}", { date: day(order.deliveredOn) }) : t("Delivered"),
    tone: "neutral",
  };
}
