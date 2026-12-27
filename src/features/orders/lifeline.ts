import type { Translate } from "@/i18n/translate";
import { addDays, daysBetween, type IsoDate } from "@/lib/dates";
import { formatDay, formatMonth } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { drawWhole, type Drawing } from "@/lib/timeline";
import { nextReturnStep, type ReturnStatus } from "@/features/returns/lifecycle";
import { openAmount, REFUND_CHECK_DAYS } from "@/features/returns/refund";
import { expectedArrival } from "./next-event";
import type { Order } from "./queries";

export type Tone = "neutral" | "accent" | "transit" | "warning" | "danger";
export type Stage = {
  key: "ordered" | "delivered" | "return" | "refund" | "warranty";
  label: string;
  detail: string;
  /**
   * done: over. now: where the purchase stands, drawn wide. next: still to come.
   * Only dates fill the line. A stage without an end says so instead of showing progress nobody knows.
   */
  state: "done" | "now" | "next";
  start: IsoDate | null;
  end: IsoDate | null;
  /** Where today stands between two known days. Only set for the stage we are in, and only when both are known. */
  line?: Drawing;
  /** "4 days left". Only where counting days helps. */
  left?: string;
  tone: Tone;
  estimated?: boolean;
};
type Context = { today: IsoDate; locale: string; t: Translate };
/** What the line needs to know. The last block is optional, so an example purchase stays small. */
export type LifelineOrder = Pick<
  Order,
  "status" | "orderedOn" | "deliveredOn" | "returnWindow" | "warranties" | "shipments" | "currency"
> & {
  returns: {
    id: string;
    status: ReturnStatus;
    createdAt: string;
    declaredOn?: IsoDate | null;
    shippedOn?: IsoDate | null;
    askedOn?: IsoDate | null;
    items?: { quantity: number }[];
  }[];
  refunds: (Pick<Order["refunds"][number], "returnId" | "status" | "expectedMinor" | "receivedMinor"> & {
    id?: string;
    receivedOn: IsoDate | null;
  })[];
} & Partial<Pick<Order, "orderedOnKnown" | "openPieces" | "keptOn" | "rights" | "withdrawalUntil">> & {
    items?: { quantity: number }[];
  };

const newest = (order: LifelineOrder) => [...order.returns].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
const sum = (items: { quantity: number }[] = []) => items.reduce((total, i) => total + i.quantity, 0);
/** Products that can still go back, although others are in a return or came back from one. */
const restOpen = (order: LifelineOrder) =>
  (order.openPieces ?? 0) > 0 && !order.keptOn && ["open", "due_soon"].includes(order.returnWindow.state);
const isOver = (status: ReturnStatus) => status === "closed" || status === "rejected";

/** Two years of warranty are not counted in days. */
const COUNTED_DAYS = 60;
function daysLeft(end: IsoDate | null, { today, t }: Context): string | undefined {
  if (!end) return undefined;
  const days = daysBetween(today, end);
  if (days > COUNTED_DAYS || days < -COUNTED_DAYS) return undefined;
  if (days < 0) return t.count(-days, "expected since yesterday", "expected for {n} days");
  return days === 0 ? t("until today") : t.count(days, "1 day left", "{n} days left");
}

/** The life of a purchase as stages. Drawn as the "lifeline" on the order page, the return page and the landing page. */
export function buildLifeline(order: LifelineOrder, context: Context): Stage[] {
  const { today, t } = context;
  const day = (d: IsoDate) => formatDay(d, context.locale, today);
  const orderedOn = order.orderedOnKnown === false ? null : order.orderedOn;
  const stages: Stage[] = [
    {
      key: "ordered",
      label: t("Ordered"),
      detail: orderedOn ? day(orderedOn) : t("Date not given"),
      state: "done",
      start: orderedOn,
      end: orderedOn,
      tone: "neutral",
    },
  ];
  if (order.status === "cancelled")
    return [
      ...stages,
      {
        key: "delivered",
        label: t("Cancelled"),
        detail: t("No delivery"),
        state: "next",
        start: null,
        end: null,
        tone: "neutral",
      },
    ];

  const problem = order.shipments.some((s) => s.status === "problem");
  const expected = expectedArrival(order);
  const arrived = order.status === "delivered";
  if (arrived) {
    stages.push({
      key: "delivered",
      label: t("Delivered"),
      detail: order.deliveredOn ? day(order.deliveredOn) : t("Date missing"),
      state: "done",
      start: orderedOn,
      end: order.deliveredOn,
      tone: "neutral",
    });
  } else {
    stages.push({
      key: "delivered",
      label: order.status === "shipped" ? t("On the way") : t("Preparing"),
      tone: problem ? "danger" : expected && expected < today ? "warning" : "transit",
      detail: problem
        ? t("Problem reported")
        : expected
          ? t("Expected {date}", { date: day(expected) })
          : t("No date yet"),
      state: "now",
      start: orderedOn,
      end: expected,
      left: daysLeft(expected, context),
    });
  }

  const latestReturn = newest(order);
  if (latestReturn && !(isOver(latestReturn.status) && restOpen(order))) {
    const sent = latestReturn.status !== "initiated";
    const n = sum(latestReturn.items);
    const total = sum(order.items);
    const declaredOn = latestReturn.declaredOn ?? null;
    const next = sent ? null : nextReturnStep({ declaredOn }, order.returnWindow, order.withdrawalUntil ?? null, today);
    const by = next ? (next.step === "late" ? next.ended : next.by) : null;
    const sentOn = latestReturn.shippedOn ?? null;
    stages.push({
      key: "return",
      label: t("Return"),
      state: sent ? "done" : "now",
      start: sent ? order.deliveredOn : (declaredOn ?? order.deliveredOn),
      end: sent ? sentOn : by,
      left: next && next.step !== "late" ? daysLeft(by, context) : undefined,
      tone: sent ? "neutral" : next?.step === "late" ? "danger" : "warning",
      detail: sent
        ? n > 0 && n < total
          ? t("{n} of {total} sent back", { n, total })
          : t("Sent back")
        : by && next?.step === "late"
          ? t("Ended {date}", { date: day(by) })
          : by
            ? t(next?.step === "declare" ? "Tell the shop by {date}" : "Send by {date}", { date: day(by) })
            : t("Not sent yet"),
      estimated: !sent && by !== null && Boolean(next?.estimated),
    });
    const refund = order.refunds.find((r) => r.returnId === latestReturn.id);
    const base = { key: "refund" as const, label: t("Refund"), start: sentOn, end: null };
    if (latestReturn.status === "refunded" || refund?.status === "received")
      stages.push({
        ...base,
        detail: refund?.receivedOn ? t("Received {date}", { date: day(refund.receivedOn) }) : t("Received"),
        state: "done",
        end: refund?.receivedOn ?? null,
        tone: "accent",
      });
    else if (latestReturn.status === "rejected")
      stages.push({ ...base, detail: t("Rejected"), state: "done", tone: "danger" });
    else if (latestReturn.status === "closed")
      stages.push({ ...base, detail: t("Closed without refund"), state: "done", tone: "neutral" });
    else {
      const end = sentOn && addDays(sentOn, REFUND_CHECK_DAYS);
      const late = end !== null && end < today;
      const asked = latestReturn.askedOn && daysBetween(latestReturn.askedOn, today) <= REFUND_CHECK_DAYS;
      stages.push({
        ...base,
        detail:
          refund && refund.receivedMinor > 0
            ? t("{amount} still missing", {
                amount: formatMoney(openAmount(refund), order.currency, context.locale),
              })
            : !sent
              ? t("After you send it")
              : end
                ? t(late ? "Expected since {date}" : "Expected by {date}", { date: day(end) })
                : t("Waiting for money"),
        state: sent ? "now" : "next",
        end,
        left: daysLeft(end, context),
        estimated: end !== null,
        tone: !sent ? "neutral" : late ? (asked ? "warning" : "danger") : "transit",
      });
    }
  } else {
    const w = order.returnWindow;
    const base = {
      key: "return" as const,
      label: t("Return window"),
      start: order.deliveredOn ?? orderedOn,
      end: w.deadline,
      estimated: w.deadline !== null && w.estimated,
    };
    if (order.keptOn)
      stages.push({ ...base, detail: t("You are keeping it"), state: "done", tone: "neutral", estimated: false });
    else if (w.deadline && w.state === "passed")
      stages.push({ ...base, detail: t("Ended {date}", { date: day(w.deadline) }), state: "done", tone: "neutral" });
    else if (w.deadline)
      stages.push({
        ...base,
        detail: t("Until {date}", { date: day(w.deadline) }),
        // Until it has arrived, the delivery is where the purchase stands.
        state: arrived ? "now" : "next",
        left: arrived ? daysLeft(w.deadline, context) : undefined,
        tone: w.state === "due_soon" ? "warning" : "accent",
      });
    else
      stages.push({
        ...base,
        detail: w.state === "waiting" ? t("Starts on delivery") : t("Not known"),
        state: arrived ? "now" : "next",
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
  const busy = stages.some((s) => s.state === "now");
  if (running) {
    const date = formatMonth(running.endsOn.slice(0, 7), "short-year", context.locale);
    stages.push({
      key: "warranty",
      label: running.legal ? t("Legal rights") : t("Guarantee"),
      detail: running.estimated ? t("At least until {date}", { date }) : t("Until {date}", { date }),
      state: busy ? "next" : "now",
      start: running.startsOn,
      end: running.endsOn,
      left: busy ? undefined : daysLeft(running.endsOn, context),
      tone: "accent",
      estimated: running.estimated,
    });
  } else if (!refunded) {
    const ended = order.warranties.length > 0 || Boolean(order.rights?.over);
    stages.push({
      key: "warranty",
      label: order.rights?.over && !order.warranties.length ? t("Legal rights") : t("Guarantee"),
      detail: ended ? t("Ended") : t("Nothing saved"),
      state: ended ? "done" : "next",
      start: null,
      end: null,
      tone: "neutral",
    });
  }
  return stages.map((stage) => {
    const { state, start, end } = stage;
    return state === "now" && start && end && start <= end
      ? { ...stage, line: drawWhole({ start, end }, today) }
      : stage;
  });
}

const returnLeft = (days: number, t: Translate) =>
  days === 0 ? t("Last day to return") : t.count(days, "1 day left to return", "{n} days left to return");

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
        text: t("Return the rest by {date}", { date: day(order.returnWindow.deadline!) }),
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
    const expected = expectedArrival(order);
    if (expected)
      return expected < context.today
        ? { text: t("Expected {date}", { date: day(expected) }), tone: "warning" }
        : { text: t("Arrives {date}", { date: day(expected) }), tone: "transit" };
    if (order.status === "shipped") return { text: t("On the way"), tone: "transit" };
    return { text: t("Ordered"), tone: "neutral" };
  }
  const w = order.returnWindow;
  if (order.keptOn) return { text: t("You are keeping it"), tone: "neutral" };
  if (w.state === "due_soon" && w.daysLeft !== null) return { text: returnLeft(w.daysLeft, t), tone: "warning" };
  if (w.state === "open" && w.deadline)
    return { text: t("Return by {date}", { date: day(w.deadline) }), tone: "accent" };
  return {
    text: order.deliveredOn ? t("Delivered {date}", { date: day(order.deliveredOn) }) : t("Delivered"),
    tone: "neutral",
  };
}
