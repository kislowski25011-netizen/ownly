import { daysBetween, monthRange, shiftMonth, type IsoDate, type Month } from "@/lib/dates";
import type { Minor } from "@/lib/money";

export type SpendingOrder = {
  id: string;
  orderedOn: IsoDate;
  /** False when orderedOn is only a stand-in, which is never shown. */
  orderedOnKnown?: boolean;
  currency: string;
  status: string;
  totalMinor: Minor;
  refundedMinor: Minor;
  retailer: string;
  isSample?: boolean;
  /** refundedMinor: money that came back for exactly this line, through a return. */
  items: { categoryId: string | null; lineMinor: Minor; refundedMinor?: Minor }[];
};

export type Budget = {
  id: string;
  label: string | null;
  /** Set when the budget covers exactly one calendar month. */
  month: Month | null;
  startsOn: IsoDate | null;
  endsOn: IsoDate | null;
  amountMinor: Minor;
  currency: string;
};

/** Refunds reduce the month the purchase was made in, so a returned item stops counting. */
export const netSpend = (order: SpendingOrder) =>
  order.status === "cancelled" ? 0 : Math.max(0, order.totalMinor - order.refundedMinor);

const inRange = (order: SpendingOrder, start: IsoDate, end: IsoDate) =>
  order.orderedOn >= start && order.orderedOn <= end;

export function totalSpend(orders: SpendingOrder[], range: { start: IsoDate; end: IsoDate }, currency: string) {
  return orders
    .filter((o) => o.currency === currency && inRange(o, range.start, range.end))
    .reduce((sum, o) => sum + netSpend(o), 0);
}

/** Other currencies are reported next to the total and never converted with a guessed rate. */
export function otherCurrencies(orders: SpendingOrder[], range: { start: IsoDate; end: IsoDate }, currency: string) {
  const totals = new Map<string, Minor>();
  for (const order of orders) {
    if (order.currency === currency || !inRange(order, range.start, range.end)) continue;
    totals.set(order.currency, (totals.get(order.currency) ?? 0) + netSpend(order));
  }
  return [...totals].filter(([, minor]) => minor > 0).map(([code, minor]) => ({ currency: code, minor }));
}

export function spendByMonth(orders: SpendingOrder[], lastMonth: Month, count: number, currency: string) {
  return Array.from({ length: count }, (_, i) => {
    const month = shiftMonth(lastMonth, i - count + 1);
    return { month, minor: totalSpend(orders, monthRange(month), currency) };
  });
}

/** Splits an amount by weights without losing a cent (largest remainder). */
export function allocate(total: Minor, weights: number[]): Minor[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum <= 0) return weights.map(() => 0);
  const exact = weights.map((w) => (total * w) / sum);
  const floors = exact.map(Math.floor);
  let rest = total - floors.reduce((a, b) => a + b, 0);
  for (const { i } of exact.map((v, i) => ({ i, r: v - floors[i] })).sort((a, b) => b.r - a.r)) {
    if (rest-- <= 0) break;
    floors[i] += 1;
  }
  return floors;
}

/**
 * Shipping and discounts are shared across an order's items in proportion to their price. A refund is taken off the
 * items that went back, and only what is left of it, such as a credit, is shared by all.
 */
export function spendByCategory(orders: SpendingOrder[], range: { start: IsoDate; end: IsoDate }, currency: string) {
  const totals = new Map<string | null, Minor>();
  for (const order of orders) {
    if (order.currency !== currency || !inRange(order, range.start, range.end)) continue;
    const net = netSpend(order);
    const priced = order.items.some((i) => i.lineMinor > 0);
    const items = order.items.length ? order.items : [{ categoryId: null, lineMinor: 1 }];
    const paid = allocate(
      order.totalMinor,
      items.map((i) => (priced ? i.lineMinor : 1)),
    );
    const parts = allocate(
      net,
      paid.map((minor, i) => Math.max(0, minor - (items[i]!.refundedMinor ?? 0))),
    );
    items.forEach((item, i) => totals.set(item.categoryId, (totals.get(item.categoryId) ?? 0) + parts[i]));
  }
  return [...totals]
    .filter(([, minor]) => minor > 0)
    .map(([categoryId, minor]) => ({ categoryId, minor }))
    .sort((a, b) => b.minor - a.minor);
}

export type BudgetStatus = {
  budget: Budget;
  range: { start: IsoDate; end: IsoDate };
  spentMinor: Minor;
  remainingMinor: Minor;
  ratio: number;
};

function measure(budget: Budget, range: { start: IsoDate; end: IsoDate }, orders: SpendingOrder[]): BudgetStatus {
  const spentMinor = totalSpend(orders, range, budget.currency);
  return {
    budget,
    range,
    spentMinor,
    remainingMinor: budget.amountMinor - spentMinor,
    ratio: budget.amountMinor > 0 ? spentMinor / budget.amountMinor : spentMinor > 0 ? 1 : 0,
  };
}

/**
 * The budget that applies on a given day: the shortest custom period containing it, otherwise the default
 * for the calendar month. A user can therefore run a Ramadan or holiday budget across two months.
 */
export function activeBudget(budgets: Budget[], orders: SpendingOrder[], day: IsoDate): BudgetStatus | null {
  const periods = budgets
    .filter(
      (b): b is Budget & { startsOn: IsoDate; endsOn: IsoDate } =>
        b.startsOn !== null && b.endsOn !== null && b.startsOn <= day && day <= b.endsOn,
    )
    .sort((a, b) => daysBetween(a.startsOn, a.endsOn) - daysBetween(b.startsOn, b.endsOn));
  if (periods[0]) return measure(periods[0], { start: periods[0].startsOn, end: periods[0].endsOn }, orders);
  const fallback = budgets.find((b) => b.startsOn === null);
  return fallback ? measure(fallback, monthRange(day.slice(0, 7)), orders) : null;
}

/** For a month view: the budget made for this month wins over the default. */
export function monthBudget(budgets: Budget[], orders: SpendingOrder[], month: Month): BudgetStatus | null {
  const range = monthRange(month);
  const match = budgets.find((b) => b.month === month) ?? budgets.find((b) => b.startsOn === null);
  return match ? measure(match, range, orders) : null;
}

export const periodStatus = (budget: Budget, orders: SpendingOrder[]) =>
  budget.startsOn && budget.endsOn ? measure(budget, { start: budget.startsOn, end: budget.endsOn }, orders) : null;
