import "server-only";
import type { Account } from "@/features/account/context";
import type { ReturnStatus } from "./lifecycle";

const FIELDS = `
  id, status, reason, notes, carrier, tracking_number, declared_on, shipped_on, received_on, asked_on, created_at, updated_at,
  order:orders!returns_order_id_user_id_fkey (id, order_number, currency, is_sample, retailer:retailers (name)),
  items:return_items!return_items_return_id_user_id_fkey (quantity, item:order_items (id, name)),
  refund:refunds (status, expected_minor, received_minor, received_on),
  events:return_events (id, from_status, to_status, happened_on, created_at)
` as const;

async function select(account: Account, id?: string) {
  let query = account.db
    .from("returns")
    .select(FIELDS)
    .eq("user_id", account.userId)
    .order("created_at", { ascending: false })
    .limit(200);
  if (id) query = query.eq("id", id);
  const { data, error } = await query;
  if (error) throw new Error(`Could not load returns (${error.code}).`);
  return data.map((r) => {
    const refund = Array.isArray(r.refund) ? r.refund[0] : r.refund;
    return {
      id: r.id,
      status: r.status as ReturnStatus,
      reason: r.reason,
      notes: r.notes,
      carrier: r.carrier,
      trackingNumber: r.tracking_number,
      declaredOn: r.declared_on,
      shippedOn: r.shipped_on,
      receivedOn: r.received_on,
      askedOn: r.asked_on,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      order: {
        id: r.order.id,
        number: r.order.order_number,
        currency: r.order.currency,
        isSample: r.order.is_sample,
        retailer: r.order.retailer.name,
      },
      items: r.items.map((i) => ({ id: i.item.id, name: i.item.name, quantity: i.quantity })),
      refund: refund
        ? {
            status: refund.status,
            expectedMinor: refund.expected_minor,
            receivedMinor: refund.received_minor,
            receivedOn: refund.received_on,
          }
        : null,
      events: [...r.events]
        .sort((a, b) => a.id - b.id)
        .map((e) => ({ id: e.id, to: e.to_status as ReturnStatus, on: e.happened_on, at: e.created_at })),
    };
  });
}
export type ReturnRecord = Awaited<ReturnType<typeof select>>[number];
export const listReturns = (account: Account) => select(account);
export const getReturn = async (account: Account, id: string) => (await select(account, id))[0] ?? null;
