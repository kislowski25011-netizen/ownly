import "server-only";
import type { Account } from "@/features/account/context";
import { isMonth, monthOf, monthRange, type IsoDate } from "@/lib/dates";
import { formatMonth } from "@/lib/format";
import { allocate, type Budget, type SpendingOrder } from "./calculations";

const PAGE = 500;

export async function loadSpendingOrders(account: Account, from: IsoDate, to: IsoDate): Promise<SpendingOrder[]> {
  const orders: SpendingOrder[] = [];
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await account.db
      .from("orders")
      .select(
        "id, ordered_on, ordered_on_known, is_sample, currency, status, total_minor, retailer:retailers (name), refunds (received_minor, return_id), items:order_items (id, category_id, quantity, unit_price_minor, price_known), returns (id, items:return_items!return_items_return_id_user_id_fkey (order_item_id, quantity))",
      )
      .gte("ordered_on", from)
      .lte("ordered_on", to)
      .order("ordered_on")
      .order("id")
      .range(offset, offset + PAGE - 1);
    if (error) throw new Error(`Could not load spending (${error.code}).`);
    for (const o of data) {
      // Products without a price share what the known ones leave of the total.
      const known = o.items.reduce((sum, i) => sum + (i.price_known ? i.quantity * i.unit_price_minor : 0), 0);
      const left = allocate(
        Math.max(0, o.total_minor - known),
        o.items.map((i) => (i.price_known ? 0 : i.quantity)),
      );
      const line = new Map(
        o.items.map((i, n) => [i.id, i.price_known ? i.quantity * i.unit_price_minor : left[n]!] as const),
      );
      const pieces = new Map(o.items.map((i) => [i.id, i.quantity]));
      const back = new Map<string, number>();
      for (const refund of o.refunds) {
        const lines = o.returns.find((r) => r.id === refund.return_id)?.items ?? [];
        const shares = allocate(
          refund.received_minor,
          lines.map((l) => (l.quantity * (line.get(l.order_item_id) ?? 0)) / (pieces.get(l.order_item_id) ?? 1)),
        );
        lines.forEach((l, i) => back.set(l.order_item_id, (back.get(l.order_item_id) ?? 0) + shares[i]!));
      }
      orders.push({
        id: o.id,
        orderedOn: o.ordered_on,
        orderedOnKnown: o.ordered_on_known,
        currency: o.currency,
        status: o.status,
        totalMinor: o.total_minor,
        retailer: o.retailer.name,
        isSample: o.is_sample,
        // Money that arrived counts at once, also while the rest is still expected.
        refundedMinor: o.refunds.reduce((sum, r) => sum + r.received_minor, 0),
        items: o.items.map((i) => ({
          categoryId: i.category_id,
          lineMinor: line.get(i.id)!,
          refundedMinor: back.get(i.id) ?? 0,
        })),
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
