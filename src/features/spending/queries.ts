import "server-only";
import type { Account } from "@/features/account/context";
import { isMonth, monthOf, monthRange, type IsoDate } from "@/lib/dates";
import { formatMonth } from "@/lib/format";
import type { Budget, SpendingOrder } from "./calculations";

const PAGE = 500;

export async function loadSpendingOrders(account: Account, from: IsoDate, to: IsoDate): Promise<SpendingOrder[]> {
  const orders: SpendingOrder[] = [];
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await account.db
      .from("orders")
      .select(
        "id, ordered_on, currency, status, total_minor, retailer:retailers (name), refunds (status, received_minor), items:order_items (category_id, quantity, unit_price_minor)",
      )
      .gte("ordered_on", from)
      .lte("ordered_on", to)
      .order("ordered_on")
      .order("id")
      .range(offset, offset + PAGE - 1);
    if (error) throw new Error(`Could not load spending (${error.code}).`);
    for (const o of data) {
      orders.push({
        id: o.id,
        orderedOn: o.ordered_on,
        currency: o.currency,
        status: o.status,
        totalMinor: o.total_minor,
        retailer: o.retailer.name,
        refundedMinor: o.refunds.filter((r) => r.status === "received").reduce((sum, r) => sum + r.received_minor, 0),
        items: o.items.map((i) => ({ categoryId: i.category_id, lineMinor: i.quantity * i.unit_price_minor })),
      });
    }
    if (data.length < PAGE) return orders;
  }
}

function exactMonth(start: IsoDate | null, end: IsoDate | null) {
  if (!start || !end) return null;
  const range = monthRange(monthOf(start));
  return start === range.start && end === range.end ? monthOf(start) : null;
}

export async function loadBudgets(account: Account): Promise<Budget[]> {
  const { data, error } = await account.db
    .from("budgets")
    .select("id, label, starts_on, ends_on, amount_minor, currency")
    .order("starts_on", { ascending: false, nullsFirst: true });
  if (error) throw new Error("Could not load budgets.");
  return data.map((b) => ({
    id: b.id,
    // A month budget stores its month instead of a name, so the name can follow the interface language.
    label: isMonth(b.label) ? formatMonth(b.label, "long", account.locale) : b.label,
    month: exactMonth(b.starts_on, b.ends_on),
    startsOn: b.starts_on,
    endsOn: b.ends_on,
    amountMinor: b.amount_minor,
    currency: b.currency,
  }));
}
