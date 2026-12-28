import "server-only";
import type { Account } from "@/features/account/context";
import { uuid } from "@/lib/validation";
import { bundleMails, stepOf, type Bundle, type MailOrder, type MailStep } from "./bundle";
import { mailDetails } from "./find";
import { MAIL_KINDS } from "./kinds";

export type WaitingMail = Bundle & { order: MailOrder | null; step: MailStep };

const ORDER = `id, order_number, status, total_minor, shipping_minor, discount_minor, retailer:retailers (name),
  items:order_items (id, name, quantity, unit_price_minor, price_known, position), returns (id, status)` as const;

async function findOrders(account: Account, bundles: Bundle[]) {
  const numbers = [...new Set(bundles.flatMap((b) => b.details.orderNumber ?? []))];
  if (numbers.length === 0) return [];
  const { data, error } = await account.db
    .from("orders")
    .select(ORDER)
    .eq("is_sample", false)
    .in("order_number", numbers)
    .limit(200);
  if (error) throw new Error(`Could not load the orders for the emails (${error.code}).`);
  return data;
}

function orderOf({ details }: Bundle, orders: Awaited<ReturnType<typeof findOrders>>): MailOrder | null {
  const same = orders.filter((o) => o.order_number === details.orderNumber);
  // Two shops can use the same number. Without a shop that fits, only a single one counts.
  const found =
    same.find((o) => o.retailer.name === details.shop) ?? (same.length === 1 && !details.shop ? same[0] : null);
  if (!found) return null;
  const items = [...found.items].sort((a, b) => a.position - b.position);
  return {
    id: found.id,
    status: found.status,
    item: items[0]?.name ?? null,
    totalMinor: found.total_minor,
    shippingMinor: found.shipping_minor,
    discountMinor: found.discount_minor,
    lines: items.map((i) => ({
      id: i.id,
      name: i.name,
      quantity: i.quantity,
      unitPriceMinor: i.price_known ? i.unit_price_minor : null,
    })),
    returns: found.returns,
  };
}

/** One entry per order, the oldest first. The files stay in the database until somebody accepts. */
export async function listWaitingMails(account: Account): Promise<WaitingMail[]> {
  const { data, error } = await account.db
    .from("mail_finds")
    .select("id, kind, sender, created_at, details, file_bytes")
    .order("created_at")
    .order("id")
    .limit(100);
  if (error) throw new Error(`Could not load the emails (${error.code}).`);
  const bundles = bundleMails(
    data.flatMap((row) => {
      const kind = MAIL_KINDS.find((k) => k === row.kind);
      const details = mailDetails.safeParse(row.details);
      return kind && details.success
        ? [
            {
              id: row.id,
              kind,
              sender: row.sender,
              createdAt: row.created_at,
              details: details.data,
              file: row.file_bytes !== null,
            },
          ]
        : [];
    }),
  );
  const orders = await findOrders(account, bundles);
  return bundles.map((bundle) => {
    const order = orderOf(bundle, orders);
    return { ...bundle, order, step: stepOf(bundle, order) };
  });
}

/** The entry that one of these mails belongs to. */
export async function getWaitingMail(account: Account, id: unknown): Promise<WaitingMail | null> {
  const parsed = uuid.safeParse(id);
  if (!parsed.success) return null;
  return (await listWaitingMails(account)).find((b) => b.mails.some((m) => m.id === parsed.data)) ?? null;
}

/** The order once more, after something was saved. */
export async function reloadOrder(account: Account, bundle: Bundle): Promise<MailOrder | null> {
  return orderOf(bundle, await findOrders(account, [bundle]));
}

export async function getMailAddress(account: Account) {
  const { data, error } = await account.db.from("mail_addresses").select("code, last_mail_at").maybeSingle();
  if (error) throw new Error(`Could not load the address (${error.code}).`);
  return data;
}
