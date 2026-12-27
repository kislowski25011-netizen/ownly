import type { Translate } from "@/i18n/translate";
import { daysBetween, monthRange, shiftMonth, type IsoDate, type Month } from "@/lib/dates";
import { netSpend, totalSpend, type BudgetStatus, type SpendingOrder } from "@/features/spending/calculations";
import { nextReturnStep, type ReturnStatus, type ReturnWindow } from "@/features/returns/lifecycle";
import { canStillGoBack } from "@/features/returns/pieces";
import { moneyState, openAmount } from "@/features/returns/refund";
import { allArrived, DELIVERY_DAYS } from "@/features/tracking/arrival";

/**
 * Attention items and insights are plain rules over the user's own records. No model writes them, so every
 * line can say exactly which numbers it came from.
 */
export type Notice = {
  key: string;
  kind: "return_deadline" | "refund" | "return_to_send" | "delivery" | "budget" | "review";
  /** What exactly happened. The first sentence of the overview is chosen by it. */
  topic:
    | "window"
    | "arrived"
    | "missing"
    | "ask_arrival"
    | "problem"
    | "pickup"
    | "late_parcel"
    | "declare"
    | "send"
    | "refund"
    | "budget"
    | "review";
  orderId?: string;
  returnId?: string;
  /** The date was worked out, not entered or given by the shop. */
  estimated?: boolean;
  urgency: "high" | "normal";
  title: string;
  detail: string;
  href: string;
  date: IsoDate | null;
};

export type NoticeInput = {
  today: IsoDate;
  orders: {
    id: string;
    title: string;
    status: string;
    retailer: { name: string };
    returnWindow: ReturnWindow;
    orderedOn: IsoDate;
    orderedOnKnown?: boolean;
    /** Pieces that are not in a return. */
    openPieces: number;
    keptOn: IsoDate | null;
    withdrawalUntil: IsoDate | null;
    returns: { id: string; status: ReturnStatus }[];
    shipments: { id: string; status: string; estimatedOn: IsoDate | null }[];
    refunds: { returnId: string | null; status: string; expectedMinor: number; receivedMinor: number }[];
    currency: string;
  }[];
  returns: {
    id: string;
    status: ReturnStatus;
    declaredOn: IsoDate | null;
    shippedOn: IsoDate | null;
    askedOn: IsoDate | null;
    order: { retailer: string };
  }[];
  budget: BudgetStatus | null;
  documentsToReview: { id: string; title: string }[];
  money: (minor: number, currency: string) => string;
  day: (date: IsoDate) => string;
  t: Translate;
};

/** Without an announced date we ask whether it has arrived. A choice of ours, not a legal period. */
const ASK_AFTER_DAYS = 14;

export function buildNotices(input: NoticeInput): Notice[] {
  const { t } = input;
  const notices: Notice[] = [];
  for (const order of input.orders) {
    const w = order.returnWindow;
    const isRest = order.returns.some((r) => r.status !== "closed" && r.status !== "rejected");
    if (w.state === "due_soon" && w.daysLeft !== null && canStillGoBack(order)) {
      const shop = order.retailer.name;
      notices.push({
        key: `deadline:${order.id}:${w.deadline}`,
        kind: "return_deadline",
        topic: "window",
        orderId: order.id,
        urgency: w.daysLeft <= 2 ? "high" : "normal",
        title: isRest
          ? w.daysLeft === 0
            ? t("Rest of your {shop} order: return window ends today", { shop })
            : t.count(
                w.daysLeft,
                "Rest of your {shop} order: return window ends tomorrow",
                "Rest of your {shop} order: return window ends in {n} days",
                { shop },
              )
          : w.daysLeft === 0
            ? t("Return window ends today: {product}", { product: order.title })
            : t.count(w.daysLeft, "Return window ends tomorrow: {product}", "{n} days left to return: {product}", {
                product: order.title,
              }),
        detail: `${order.retailer.name}, ${input.day(w.deadline!)} ${w.estimated ? t("(estimated)") : t("(date you entered)")}`,
        href: `/orders/${order.id}`,
        date: w.deadline,
      });
    }
    const age = daysBetween(order.orderedOn, input.today);
    const open = order.status === "ordered" || order.status === "shipped";
    // Parcels with a date of their own, a problem or a pickup speak for themselves below.
    const silent = !order.shipments.some((s) => s.estimatedOn || ["problem", "ready_for_pickup"].includes(s.status));
    if (allArrived(order)) {
      notices.push({
        key: `arrived:${order.id}`,
        kind: "delivery",
        topic: "arrived",
        orderId: order.id,
        urgency: "normal",
        title: t("Has everything from {shop} arrived?", { shop: order.retailer.name }),
        detail: t("The parcel is delivered. The return window starts once you confirm it."),
        href: `/orders/${order.id}`,
        date: null,
      });
    } else if (open && silent && order.orderedOnKnown !== false && age > ASK_AFTER_DAYS) {
      const late = age > DELIVERY_DAYS;
      notices.push({
        key: `missing:${order.id}:${late ? DELIVERY_DAYS : ASK_AFTER_DAYS}`,
        kind: "delivery",
        topic: late ? "missing" : "ask_arrival",
        orderId: order.id,
        urgency: late ? "high" : "normal",
        title: t(
          late ? "{product} has not arrived after {n} days" : "Has {product} arrived? It was ordered {n} days ago",
          {
            product: order.title,
            n: age,
          },
        ),
        detail: late
          ? t("Unless another date was agreed, shops usually have to deliver within 30 days.")
          : t("Mark it as delivered if it has arrived."),
        href: `/orders/${order.id}`,
        date: null,
      });
    }
    for (const s of order.shipments) {
      if (order.status === "delivered") break;
      if (s.status === "problem" || s.status === "ready_for_pickup") {
        notices.push({
          key: `shipment:${s.id}:${s.status}`,
          kind: "delivery",
          topic: s.status === "problem" ? "problem" : "pickup",
          orderId: order.id,
          urgency: s.status === "problem" ? "high" : "normal",
          title: t(s.status === "problem" ? "Delivery problem with {product}" : "{product} is ready for pickup", {
            product: order.title,
          }),
          detail: order.retailer.name,
          href: `/orders/${order.id}`,
          date: null,
        });
      } else if (s.status !== "delivered" && s.estimatedOn && s.estimatedOn < input.today) {
        const late = daysBetween(s.estimatedOn, input.today);
        notices.push({
          key: `late:${s.id}:${s.estimatedOn}`,
          kind: "delivery",
          topic: "late_parcel",
          orderId: order.id,
          urgency: "normal",
          title: t.count(
            late,
            "{product} is 1 day past its expected delivery",
            "{product} is {n} days past its expected delivery",
            { product: order.title },
          ),
          detail: `${order.retailer.name}. ${t("Mark it as delivered if it has arrived.")}`,
          href: `/orders/${order.id}`,
          date: s.estimatedOn,
        });
      }
    }
  }
  for (const r of input.returns) {
    const order = input.orders.find((o) => o.returns.some((x) => x.id === r.id));
    if (r.status === "initiated") {
      const w = order?.returnWindow;
      const next = w ? nextReturnStep(r, w, order.withdrawalUntil, input.today) : null;
      const by = next && next.step !== "late" ? next.by : null;
      const left = by ? daysBetween(input.today, by) : null;
      const estimated = next?.estimated ? ` ${t("(estimated)")}` : "";
      notices.push({
        key: next?.step === "declare" ? `declare:${r.id}` : `send:${r.id}`,
        kind: "return_to_send",
        topic: next?.step === "declare" ? "declare" : "send",
        orderId: order?.id,
        returnId: r.id,
        estimated: next?.estimated,
        urgency: left !== null && left <= 5 ? "high" : "normal",
        title:
          next?.step === "declare"
            ? t("Tell {shop} that you are withdrawing", { shop: r.order.retailer })
            : t("Send your return to {shop}", { shop: r.order.retailer }),
        detail:
          next?.step === "late"
            ? t("The return window ended on {date}.", { date: input.day(next.ended) }) + estimated
            : by && left !== null && left >= 0
              ? t("By {date}", { date: input.day(by) }) + estimated
              : t("Not marked as sent yet"),
        href: `/returns/${r.id}`,
        date: by,
      });
    }
    const refund = order?.refunds.find((x) => x.returnId === r.id) ?? null;
    const money = moneyState({ ...r, refund }, input.today);
    if (money === "late" || money === "short") {
      const since = r.askedOn ?? r.shippedOn;
      const waiting = since ? daysBetween(since, input.today) : 0;
      notices.push({
        // Asking the shop starts a new round, so it may be mentioned (and mailed) once more.
        key: `refund:${r.id}${r.askedOn ? `@${r.askedOn}` : money === "short" ? "@short" : ""}:${Math.floor(waiting / 7)}`,
        kind: "refund",
        topic: "refund",
        orderId: order?.id,
        returnId: r.id,
        urgency: "high",
        title:
          refund && order
            ? t("{amount} from {shop} is still open", {
                amount: input.money(openAmount(refund), order.currency),
                shop: r.order.retailer,
              })
            : t("Refund from {shop} is still open", { shop: r.order.retailer }),
        detail:
          money === "short"
            ? t("Less arrived than you expected. You could ask the shop now.")
            : r.askedOn
              ? t("You asked the shop {n} days ago. A second message with a date can help.", { n: waiting })
              : t("Sent back {n} days ago. You could ask the shop now.", { n: waiting }),
        href: `/returns/${r.id}`,
        date: since,
      });
    }
  }
  if (input.budget && input.budget.ratio >= 0.9) {
    const { budget, range, remainingMinor } = input.budget;
    const over = remainingMinor < 0;
    notices.push({
      key: `budget:${budget.id}:${range.start}:${over ? "over" : "near"}`,
      kind: "budget",
      topic: "budget",
      urgency: "normal",
      title: t(over ? "{budget}: {amount} over" : "{budget}: {amount} left", {
        budget: budget.label ?? t("Monthly budget"),
        amount: input.money(Math.abs(remainingMinor), budget.currency),
      }),
      detail: t("Based on the orders recorded in OWNLY AI"),
      href: "/spending",
      date: null,
    });
  }
  for (const d of input.documentsToReview) {
    notices.push({
      key: `review:${d.id}`,
      kind: "review",
      topic: "review",
      urgency: "normal",
      title: t("Check the details read from {document}", { document: d.title }),
      detail: t("Nothing is saved to an order until you confirm"),
      href: `/documents/${d.id}`,
      date: null,
    });
  }
  return notices.sort((a, b) =>
    a.urgency === b.urgency ? (a.date ?? "9999").localeCompare(b.date ?? "9999") : a.urgency === "high" ? -1 : 1,
  );
}

export type Insight = { id: string; text: string; because: string; href?: string };

export function buildInsights(input: {
  orders: SpendingOrder[];
  month: Month;
  currency: string;
  today: IsoDate;
  categoryName: (id: string | null) => string;
  categories: { categoryId: string | null; minor: number }[];
  money: (minor: number, currency: string) => string;
  deliveredWithoutInvoice: number;
  /** Product names of recent orders, one entry per order line. */
  recentProducts: string[];
  t: Translate;
}): Insight[] {
  const { orders, month, currency, money, t } = input;
  const insights: Insight[] = [];
  const range = monthRange(month);
  const thisMonth = orders.filter(
    (o) => o.currency === currency && o.orderedOn >= range.start && o.orderedOn <= range.end && netSpend(o) > 0,
  );
  const current = totalSpend(orders, range, currency);

  // Compare with the average of the previous three months, but only when all three have purchases.
  const previous = [1, 2, 3].map((n) => totalSpend(orders, monthRange(shiftMonth(month, -n)), currency));
  if (previous.every((v) => v > 0) && current > 0) {
    const average = Math.round(previous.reduce((a, b) => a + b, 0) / 3);
    const change = Math.round(((current - average) / average) * 100);
    if (Math.abs(change) >= 20) {
      const soFar = input.today <= range.end;
      insights.push({
        id: "trend",
        text: t(
          change > 0
            ? "You have spent {n}% more than in your usual month."
            : soFar
              ? "You have spent {n}% less than in your usual month so far."
              : "You have spent {n}% less than in your usual month.",
          { n: Math.abs(change) },
        ),
        because: t("{now} now, {average} on average over the three months before.", {
          now: money(current, currency),
          average: money(average, currency),
        }),
        href: "/spending",
      });
    }
  }
  const top = input.categories[0];
  if (top && current > 0 && input.categories.length > 1 && top.minor / current >= 0.4) {
    insights.push({
      id: "category",
      text: t("{category} is your biggest category this month.", { category: input.categoryName(top.categoryId) }),
      because: t("{part} of {total}.", { part: money(top.minor, currency), total: money(current, currency) }),
      href: "/spending",
    });
  }
  const shops = new Map<string, number>();
  for (const o of thisMonth) shops.set(o.retailer, (shops.get(o.retailer) ?? 0) + 1);
  const [shop] = [...shops].sort((a, b) => b[1] - a[1]);
  if (shop && shop[1] >= 3)
    insights.push({
      id: "shop",
      text: t("You ordered from {shop} {n} times this month.", { shop: shop[0], n: shop[1] }),
      because: t("Counted from {n} orders dated this month.", { n: thisMonth.length }),
      href: `/orders?q=${encodeURIComponent(shop[0])}`,
    });
  const repeats = new Map<string, { name: string; count: number }>();
  for (const name of input.recentProducts) {
    const key = name.trim().toLowerCase();
    repeats.set(key, { name, count: (repeats.get(key)?.count ?? 0) + 1 });
  }
  const [repeat] = [...repeats.values()].sort((a, b) => b.count - a.count);
  if (repeat && repeat.count >= 2)
    insights.push({
      id: "repeat",
      text: t("You bought {product} {n} times in six months.", { product: repeat.name, n: repeat.count }),
      because: t("Counted by product name."),
      href: `/orders?q=${encodeURIComponent(repeat.name)}`,
    });
  if (input.deliveredWithoutInvoice > 0) {
    insights.push({
      id: "invoices",
      text: t.count(
        input.deliveredWithoutInvoice,
        "1 delivered order has no invoice yet.",
        "{n} delivered orders have no invoice yet.",
      ),
      because: t("You will want the invoice if something breaks and you need to prove the purchase."),
      href: "/orders?status=delivered",
    });
  }
  return insights;
}
