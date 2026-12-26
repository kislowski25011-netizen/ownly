import { daysBetween, monthRange, shiftMonth, type IsoDate, type Month } from "@/lib/dates";
import { netSpend, totalSpend, type BudgetStatus, type SpendingOrder } from "@/features/spending/calculations";
import type { ReturnWindow } from "@/features/returns/lifecycle";
import type { ReturnStatus } from "@/features/returns/lifecycle";

/**
 * Attention items and insights are plain rules over the user's own records. No model writes them, so every
 * line can say exactly which numbers it came from.
 */
export type Notice = {
  key: string;
  kind: "return_deadline" | "refund" | "return_to_send" | "delivery" | "budget" | "review";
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
    returns: { id: string; status: ReturnStatus }[];
    shipments: { id: string; status: string; estimatedOn: IsoDate | null }[];
    refunds: { returnId: string | null; status: string; expectedMinor: number }[];
    currency: string;
  }[];
  returns: { id: string; status: ReturnStatus; shippedOn: IsoDate | null; order: { retailer: string } }[];
  budget: BudgetStatus | null;
  documentsToReview: { id: string; title: string }[];
  money: (minor: number, currency: string) => string;
  day: (date: IsoDate) => string;
};

/** After this many days without money we suggest asking the shop. EU law generally expects refunds within 14 days. */
export const REFUND_CHECK_DAYS = 14;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
export const daysLeftText = (days: number) => (days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`);

export function buildNotices(input: NoticeInput): Notice[] {
  const notices: Notice[] = [];
  for (const order of input.orders) {
    const w = order.returnWindow;
    const hasReturn = order.returns.length > 0;
    if (w.state === "due_soon" && w.daysLeft !== null && !hasReturn) {
      notices.push({
        key: `deadline:${order.id}:${w.deadline}`,
        kind: "return_deadline",
        urgency: w.daysLeft <= 2 ? "high" : "normal",
        title: `Return window for ${order.title} ends ${daysLeftText(w.daysLeft)}`,
        detail: `${order.retailer.name}, ${input.day(w.deadline!)} (${w.estimated ? "estimated" : "date you entered"})`,
        href: `/orders/${order.id}`,
        date: w.deadline,
      });
    }
    for (const s of order.shipments) {
      if (s.status === "problem" || s.status === "ready_for_pickup") {
        notices.push({
          key: `shipment:${s.id}:${s.status}`,
          kind: "delivery",
          urgency: s.status === "problem" ? "high" : "normal",
          title: s.status === "problem" ? `Delivery problem with ${order.title}` : `${order.title} is ready for pickup`,
          detail: order.retailer.name,
          href: `/orders/${order.id}`,
          date: null,
        });
      } else if (s.status !== "delivered" && s.estimatedOn && s.estimatedOn < input.today) {
        const late = daysBetween(s.estimatedOn, input.today);
        notices.push({
          key: `late:${s.id}:${s.estimatedOn}`,
          kind: "delivery",
          urgency: "normal",
          title: `${order.title} is ${plural(late, "day")} past its expected delivery`,
          detail: `${order.retailer.name}. Mark it as delivered if it has arrived.`,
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
      const soon = w?.daysLeft != null && w.daysLeft <= 5;
      notices.push({
        key: `send:${r.id}`,
        kind: "return_to_send",
        urgency: soon ? "high" : "normal",
        title: `Send your return to ${r.order.retailer}`,
        detail:
          w?.daysLeft != null && w.daysLeft >= 0
            ? `The return window ends ${daysLeftText(w.daysLeft)}${w.estimated ? " (estimated)" : ""}`
            : "Not marked as sent yet",
        href: `/returns/${r.id}`,
        date: w?.deadline ?? null,
      });
    }
    if (["shipped", "received", "refund_pending"].includes(r.status) && r.shippedOn) {
      const waiting = daysBetween(r.shippedOn, input.today);
      if (waiting > REFUND_CHECK_DAYS) {
        const refund = order?.refunds.find((x) => x.returnId === r.id);
        notices.push({
          key: `refund:${r.id}:${Math.floor(waiting / 7)}`,
          kind: "refund",
          urgency: "high",
          title: `${refund && order ? `${input.money(refund.expectedMinor, order.currency)} from ` : "Refund from "}${r.order.retailer} is still open`,
          detail: `You sent the return ${plural(waiting, "day")} ago. It may be time to ask the shop.`,
          href: `/returns/${r.id}`,
          date: r.shippedOn,
        });
      }
    }
  }
  if (input.budget && input.budget.ratio >= 0.9) {
    const { budget, range, remainingMinor } = input.budget;
    const over = remainingMinor < 0;
    notices.push({
      key: `budget:${budget.id}:${range.start}:${over ? "over" : "near"}`,
      kind: "budget",
      urgency: "normal",
      title: over
        ? `${input.money(-remainingMinor, budget.currency)} over your ${budget.label ?? "monthly"} budget`
        : `${input.money(remainingMinor, budget.currency)} left in your ${budget.label ?? "monthly"} budget`,
      detail: "Based on the orders recorded in OWNLY AI",
      href: "/spending",
      date: null,
    });
  }
  for (const d of input.documentsToReview) {
    notices.push({
      key: `review:${d.id}`,
      kind: "review",
      urgency: "normal",
      title: `Check the details read from ${d.title}`,
      detail: "Nothing is saved to an order until you confirm",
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
}): Insight[] {
  const { orders, month, currency, money } = input;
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
      insights.push({
        id: "trend",
        text: `You have spent ${Math.abs(change)}% ${change > 0 ? "more" : "less"} than your usual month${input.today <= range.end && change < 0 ? " so far" : ""}.`,
        because: `${money(current, currency)} now, ${money(average, currency)} on average over the three months before.`,
        href: "/spending",
      });
    }
  }
  const top = input.categories[0];
  if (top && current > 0 && input.categories.length > 1 && top.minor / current >= 0.4) {
    insights.push({
      id: "category",
      text: `${input.categoryName(top.categoryId)} is your biggest category this month.`,
      because: `${money(top.minor, currency)} of ${money(current, currency)}.`,
      href: "/spending",
    });
  }
  const shops = new Map<string, number>();
  for (const o of thisMonth) shops.set(o.retailer, (shops.get(o.retailer) ?? 0) + 1);
  const [shop] = [...shops].sort((a, b) => b[1] - a[1]);
  if (shop && shop[1] >= 3)
    insights.push({
      id: "shop",
      text: `You ordered from ${shop[0]} ${shop[1]} times this month.`,
      because: `Counted from ${plural(thisMonth.length, "order")} dated this month.`,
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
      text: `You bought ${repeat.name} ${repeat.count} times in six months.`,
      because: "Counted by product name.",
      href: `/orders?q=${encodeURIComponent(repeat.name)}`,
    });
  if (input.deliveredWithoutInvoice > 0) {
    insights.push({
      id: "invoices",
      text: `${plural(input.deliveredWithoutInvoice, "delivered order")} ${input.deliveredWithoutInvoice === 1 ? "has" : "have"} no invoice yet.`,
      because: "You will want the invoice if something breaks and you need to prove the purchase.",
      href: "/orders?status=delivered",
    });
  }
  return insights;
}
