import "server-only";
import type { Account } from "@/features/account/context";
import type { SpecialPeriod } from "@/features/returns/lifecycle";
import type { Shop } from "./estimate";
import { arrivalOf, type FormState } from "./form-state";
import type { OrderStatus } from "./status";

/** Every shop the form can suggest, with the rule its return date is estimated from. */
export async function listShops(account: Account): Promise<(Shop & { website: string | null })[]> {
  const { data, error } = await account.db
    .from("retailers")
    .select(
      "id, user_id, name, website, return_window_days, return_window_basis, sellers, special:retailer_special_periods (counted_on, from_on, to_on, until_on, days)",
    )
    .order("name")
    .limit(1000);
  if (error) throw new Error(`Could not load shops (${error.code}).`);
  const own = new Set(data.filter((r) => r.user_id).map((r) => r.name.toLowerCase()));
  return data
    .filter((r) => r.user_id || !own.has(r.name.toLowerCase()))
    .map((r) => ({
      id: r.id,
      name: r.name,
      website: r.website,
      windowDays: r.return_window_days,
      basis: r.return_window_basis,
      own: r.user_id !== null,
      sellers: r.sellers as Shop["sellers"],
      special: r.special.map((p) => ({
        countedOn: p.counted_on as SpecialPeriod["countedOn"],
        from: p.from_on,
        to: p.to_on,
        until: p.until_on,
        days: p.days,
      })),
    }));
}

/** The last shops the person bought from, newest first. Sample orders do not count. */
export async function recentShops(account: Account, count = 4): Promise<string[]> {
  const { data, error } = await account.db
    .from("orders")
    .select("retailer:retailers (name)")
    .eq("is_sample", false)
    .order("created_at", { ascending: false })
    .limit(40);
  if (error) throw new Error(`Could not load the last shops (${error.code}).`);
  return [...new Set(data.map((o) => o.retailer.name))].slice(0, count);
}

/** One order the way the form holds it, with the version it was read in. */
export async function getOrderForm(account: Account, id: string) {
  const { data: o, error } = await account.db
    .from("orders")
    .select(
      `order_number, status, ordered_on, ordered_on_known, delivered_on, currency, shipping_minor, discount_minor,
       total_minor, return_deadline, notes, bought_from_business, updated_at, retailer:retailers (name),
       items:order_items (id, position, name, quantity, unit_price_minor, price_known, category_id)`,
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`Could not load the order (${error.code}).`);
  if (!o) return null;
  const delivered = o.status === "delivered";
  const form: FormState = {
    retailerName: o.retailer.name,
    arrival: delivered ? (o.delivered_on ? arrivalOf(o.delivered_on, account.today) : "other") : "not_yet",
    status: delivered ? "ordered" : (o.status as OrderStatus),
    deliveredOn: o.delivered_on ?? "",
    orderedOn: o.ordered_on_known ? o.ordered_on : "",
    fromBusiness: o.bought_from_business,
    items: [...o.items]
      .sort((a, b) => a.position - b.position)
      .map((i) => ({
        key: i.id,
        id: i.id,
        name: i.name,
        quantity: String(i.quantity),
        price: i.price_known ? i.unit_price_minor : null,
        categoryId: i.category_id ?? "",
      })),
    total: o.total_minor,
    orderNumber: o.order_number ?? "",
    currency: o.currency,
    shipping: o.shipping_minor || null,
    discount: o.discount_minor || null,
    returnDeadline: o.return_deadline ?? "",
    notes: o.notes ?? "",
    tracking: { carrier: "", number: "" },
  };
  return { form, updatedAt: o.updated_at };
}
