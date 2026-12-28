import "server-only";
import type { Account } from "@/features/account/context";
import {
  getReturnWindow,
  soldByBusiness,
  withdrawalEnd,
  type ReturnStatus,
  type Sellers,
  type SpecialPeriod,
} from "@/features/returns/lifecycle";
import { piecesGoingBack } from "@/features/returns/pieces";
import { statutoryEstimate } from "@/features/returns/rights";
import type { ShipmentStatus } from "@/features/tracking/carriers";
import { productKind } from "./kind";
import { samplePhoto } from "@/features/samples/photos";
import { photoUrl } from "./photos";
import type { OrderStatus } from "./status";

const SUMMARY = `
  id, order_number, status, ordered_on, ordered_on_known, delivered_on, kept_on, bought_from_business, currency, shipping_minor, discount_minor, total_minor,
  return_deadline, notes, source, is_sample, created_at, updated_at,
  retailer:retailers (id, user_id, name, website, return_window_days, return_window_basis, return_policy_url, policy_source, policy_checked_on, policy_note, sellers,
    special:retailer_special_periods (counted_on, from_on, to_on, until_on, days)),
  items:order_items (id, position, name, quantity, unit_price_minor, price_known, photo_path, photo_link, category_id, category:spending_categories (slug)),
  shipments (id, carrier, tracking_number, status, status_source, estimated_delivery_on, last_synced_at, updated_at, events:shipment_events (id, status, description, location, occurred_at, source)),
  returns (id, status, created_at, declared_on, shipped_on, asked_on, updated_at, items:return_items!return_items_return_id_user_id_fkey (order_item_id, quantity)),
  refunds (id, return_id, status, expected_minor, received_minor, received_on, note, updated_at),
  warranties (id, order_item_id, kind, provider, starts_on, ends_on, notes),
  documents (id, title, kind, created_at)
` as const;

async function selectOrders(account: Account, ids: string[]) {
  const { data, error } = await account.db.from("orders").select(SUMMARY).in("id", ids);
  if (error) throw new Error(`Could not load orders (${error.code}).`);
  return data;
}
type OrderRow = Awaited<ReturnType<typeof selectOrders>>[number];

export function toOrder(row: OrderRow, account: Pick<Account, "today" | "country" | "reminderDays" | "t">) {
  const returns = row.returns.map((r) => ({
    id: r.id,
    status: r.status as ReturnStatus,
    createdAt: r.created_at,
    declaredOn: r.declared_on,
    shippedOn: r.shipped_on,
    askedOn: r.asked_on,
    items: r.items.map((i) => ({ orderItemId: i.order_item_id, quantity: i.quantity })),
  }));
  const goingBack = piecesGoingBack(returns);
  const refunded = piecesGoingBack(returns, "refunded");
  const items = [...row.items]
    .sort((a, b) => a.position - b.position)
    .map((i) => ({
      id: i.id,
      name: i.name,
      quantity: i.quantity,
      /** Null when only the total is known. */
      unitPriceMinor: i.price_known ? i.unit_price_minor : null,
      categoryId: i.category_id,
      categorySlug: i.category?.slug ?? null,
      kind: productKind(i.name, i.category?.slug ?? null),
      /** The person's own photo. Products of the sample orders have one from a catalogue instead. */
      photo: photoUrl(i.id, i.photo_path) ?? (row.is_sample ? samplePhoto(i.name) : null),
      samplePhoto: row.is_sample && !i.photo_path,
      /** A mail named the shop's picture, and it still has to be loaded. */
      photoWaiting: !i.photo_path && i.photo_link !== null,
      /** Pieces that are not in a return. */
      openQuantity: Math.max(0, i.quantity - (goingBack[i.id] ?? 0)),
      refundedQuantity: refunded[i.id] ?? 0,
    }));
  const retailer = {
    id: row.retailer.id,
    name: row.retailer.name,
    website: row.retailer.website,
    windowDays: row.retailer.return_window_days,
    basis: row.retailer.return_window_basis,
    checkedOn: row.retailer.policy_checked_on,
    policySource: row.retailer.policy_source,
    policyUrl: row.retailer.return_policy_url,
    policyNote: row.retailer.policy_note,
    special: row.retailer.special.map((p) => ({
      countedOn: p.counted_on as SpecialPeriod["countedOn"],
      from: p.from_on,
      to: p.to_on,
      until: p.until_on,
      days: p.days,
    })),
    own: row.retailer.user_id !== null,
    sellers: row.retailer.sellers as Sellers,
  };
  const facts = {
    status: row.status,
    orderedOn: row.ordered_on,
    orderedOnKnown: row.ordered_on_known,
    deliveredOn: row.delivered_on,
    returnDeadline: row.return_deadline,
    boughtFromBusiness: row.bought_from_business,
    retailer,
  };
  return {
    id: row.id,
    orderNumber: row.order_number,
    status: row.status as OrderStatus,
    /** Only a stand-in when orderedOnKnown is false. Never show it as the order date then. */
    orderedOn: row.ordered_on,
    orderedOnKnown: row.ordered_on_known,
    deliveredOn: row.delivered_on,
    keptOn: row.kept_on,
    boughtFromBusiness: row.bought_from_business,
    currency: row.currency,
    shippingMinor: row.shipping_minor,
    discountMinor: row.discount_minor,
    totalMinor: row.total_minor,
    returnDeadline: row.return_deadline,
    notes: row.notes,
    source: row.source,
    isSample: row.is_sample,
    /** The last time anything about it was saved: the order, a parcel, a return, money or a document. */
    updatedAt: [
      row.updated_at,
      ...[row.shipments, row.returns, row.refunds].flatMap((rows) => rows.map((r) => r.updated_at)),
      ...row.documents.map((d) => d.created_at),
    ].reduce((a, b) => (Date.parse(b) > Date.parse(a) ? b : a)),
    retailer,
    items,
    title:
      items.length > 1
        ? account.t("{product} and {n} more", { product: items[0].name, n: items.length - 1 })
        : (items[0]?.name ?? account.t("Order||noun")),
    shipments: row.shipments.map((s) => ({
      id: s.id,
      carrier: s.carrier,
      trackingNumber: s.tracking_number,
      status: s.status as ShipmentStatus,
      statusSource: s.status_source as "user" | "carrier",
      estimatedOn: s.estimated_delivery_on,
      syncedAt: s.last_synced_at,
      updatedAt: s.updated_at,
      events: [...s.events]
        .sort((a, b) => b.occurred_at.localeCompare(a.occurred_at))
        .map((e) => ({
          id: e.id,
          /** Usually a ShipmentStatus. A carrier can also send one the app does not know. */
          status: e.status,
          description: e.description,
          location: e.location,
          at: e.occurred_at,
          source: e.source as "user" | "carrier",
        })),
    })),
    returns,
    openPieces: items.reduce((sum, i) => sum + i.openQuantity, 0),
    refunds: row.refunds.map((r) => ({
      id: r.id,
      returnId: r.return_id,
      status: r.status as "pending" | "received" | "rejected",
      expectedMinor: r.expected_minor,
      receivedMinor: r.received_minor,
      receivedOn: r.received_on,
      note: r.note,
    })),
    warranties: row.warranties.map((w) => ({
      id: w.id,
      itemId: w.order_item_id,
      kind: w.kind,
      provider: w.provider,
      startsOn: w.starts_on,
      endsOn: w.ends_on,
      notes: w.notes,
    })),
    documents: row.documents.map((d) => ({ id: d.id, title: d.title, kind: d.kind })),
    returnWindow: getReturnWindow(facts, account),
    /** The last day to declare a withdrawal, also while the shop allows longer. */
    withdrawalUntil: withdrawalEnd(facts, account.country),
    rights: statutoryEstimate({
      ...facts,
      today: account.today,
      country: account.country,
      privateSeller: !soldByBusiness(facts),
      items,
      hasSavedStatutory: row.warranties.some((w) => w.kind === "statutory"),
    }),
  };
}
export type Order = ReturnType<typeof toOrder>;

export type OrderFilters = {
  query?: string;
  status?: OrderStatus;
  retailer?: string;
  category?: string;
  from?: string;
  to?: string;
  sort?: "newest" | "oldest" | "highest" | "lowest";
  page?: number;
  pageSize?: number;
};

export async function searchOrders(account: Account, filters: OrderFilters = {}) {
  const pageSize = filters.pageSize ?? 25;
  const page = Math.max(1, filters.page ?? 1);
  const { data, error } = await account.db.rpc("search_orders", {
    p_query: filters.query || undefined,
    p_status: filters.status,
    p_retailer: filters.retailer,
    p_category: filters.category,
    p_from: filters.from,
    p_to: filters.to,
    p_sort: filters.sort ?? "newest",
    p_limit: pageSize,
    p_offset: (page - 1) * pageSize,
  });
  if (error) throw new Error(`Could not search orders (${error.code}).`);
  if (data.length === 0) return { orders: [], total: 0, page, pageCount: 1 };
  const rows = new Map(
    (
      await selectOrders(
        account,
        data.map((d) => d.id),
      )
    ).map((r) => [r.id, r]),
  );
  const orders = data.flatMap((d) => {
    const row = rows.get(d.id);
    return row ? [toOrder(row, account)] : [];
  });
  const total = Number(data[0].total_count);
  return { orders, total, page, pageCount: Math.max(1, Math.ceil(total / pageSize)) };
}

export async function getOrder(account: Account, id: string) {
  const [row] = await selectOrders(account, [id]);
  return row ? toOrder(row, account) : null;
}

export const getOrders = async (account: Account, ids: string[]) =>
  ids.length ? (await selectOrders(account, ids)).map((row) => toOrder(row, account)) : [];

/** Orders that can still matter today: not finished, or delivered recently enough to have an open return window. */
export async function currentOrders(account: Account) {
  const { data, error } = await account.db
    .from("orders")
    .select(SUMMARY)
    .eq("user_id", account.userId)
    .neq("status", "cancelled")
    .order("ordered_on", { ascending: false })
    .limit(200);
  if (error) throw new Error(`Could not load orders (${error.code}).`);
  return data.map((row) => toOrder(row, account));
}

export async function listRetailers(account: Account) {
  const { data, error } = await account.db.from("retailers").select("id, name, user_id").order("name");
  if (error) throw new Error("Could not load shops.");
  return data.map((r) => ({ id: r.id, name: r.name }));
}

export async function listCategories(account: Account) {
  const { data, error } = await account.db
    .from("spending_categories")
    .select("id, slug, name")
    .order("sort_order")
    .order("name");
  if (error) throw new Error("Could not load categories.");
  return data.map((c) => ({ ...c, name: account.t.known(c.name) }));
}
