import "server-only";
import type { Account } from "@/features/account/context";
import { uuid } from "@/lib/validation";
import { isComplete, mailDetails, type MailDetails } from "./find";
import { MAIL_KINDS, type MailKind } from "./kinds";

export type MailOrder = { id: string; status: string; item: string | null };
/** What one press does. "form" opens the order form, "look" leads to the order, because the mail changes nothing by itself. */
export type MailStep = "save" | "form" | "parcel" | "delivered" | "cancelled" | "look" | "confirm";
export type WaitingMail = {
  id: string;
  kind: MailKind;
  sender: string | null;
  createdAt: string;
  details: MailDetails;
  order: MailOrder | null;
  step: MailStep;
};

function stepOf(kind: MailKind, details: MailDetails, order: MailOrder | null): MailStep {
  if (kind === "confirmation") return "confirm";
  if (kind === "return" || kind === "refund") return "look";
  if (kind === "order" || kind === "invoice")
    // An invoice does not say whether the parcel has arrived, so somebody has to answer that.
    return order ? "look" : kind === "order" && isComplete(details) ? "save" : "form";
  if (kind === "cancelled") return order && order.status !== "delivered" ? "cancelled" : "look";
  if (!order) return "form";
  if (kind === "shipping") return order.status === "cancelled" ? "look" : "parcel";
  return order.status === "delivered" || !details.day ? "look" : "delivered";
}

async function resolve(
  account: Account,
  rows: { id: string; kind: string; sender: string | null; created_at: string; details: unknown }[],
): Promise<WaitingMail[]> {
  const mails = rows.flatMap((row) => {
    const kind = MAIL_KINDS.find((k) => k === row.kind);
    const details = mailDetails.safeParse(row.details);
    return kind && details.success ? [{ row, kind, details: details.data }] : [];
  });
  const numbers = [...new Set(mails.flatMap((m) => m.details.orderNumber ?? []))];
  const { data: orders, error } = numbers.length
    ? await account.db
        .from("orders")
        .select("id, order_number, status, retailer:retailers (name), items:order_items (name, position)")
        .eq("is_sample", false)
        .in("order_number", numbers)
        .limit(200)
    : { data: [], error: null };
  if (error) throw new Error(`Could not load the orders for the emails (${error.code}).`);
  return mails.map(({ row, kind, details }) => {
    const same = orders.filter((o) => o.order_number === details.orderNumber);
    // Two shops can use the same number. Without a shop that fits, only a single one counts.
    const found =
      same.find((o) => o.retailer.name === details.shop) ?? (same.length === 1 && !details.shop ? same[0] : null);
    const first = found ? [...found.items].sort((a, b) => a.position - b.position)[0] : null;
    const order = found ? { id: found.id, status: found.status, item: first?.name ?? null } : null;
    return {
      id: row.id,
      kind,
      sender: row.sender,
      createdAt: row.created_at,
      details,
      order,
      step: stepOf(kind, details, order),
    };
  });
}

const COLUMNS = "id, kind, sender, created_at, details";
/** Oldest first, so an order comes before its parcel. */
export async function listWaitingMails(account: Account): Promise<WaitingMail[]> {
  const { data, error } = await account.db.from("mail_finds").select(COLUMNS).order("created_at").limit(100);
  if (error) throw new Error(`Could not load the emails (${error.code}).`);
  const mails = await resolve(account, data);
  // A parcel of an order that is still waiting here comes up once the order is taken over or ignored.
  const waiting = new Set(mails.flatMap((m) => (m.kind === "order" ? (m.details.orderNumber ?? []) : [])));
  return mails.filter((m) => m.kind === "order" || m.order || !waiting.has(m.details.orderNumber ?? ""));
}
export async function getWaitingMail(account: Account, id: unknown): Promise<WaitingMail | null> {
  const parsed = uuid.safeParse(id);
  if (!parsed.success) return null;
  const { data, error } = await account.db.from("mail_finds").select(COLUMNS).eq("id", parsed.data).maybeSingle();
  if (error) throw new Error(`Could not load the email (${error.code}).`);
  return data ? ((await resolve(account, [data]))[0] ?? null) : null;
}
export async function getMailAddress(account: Account) {
  const { data, error } = await account.db.from("mail_addresses").select("code, last_mail_at").maybeSingle();
  if (error) throw new Error(`Could not load the address (${error.code}).`);
  return data;
}
