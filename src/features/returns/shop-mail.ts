import "server-only";
import type { Account } from "@/features/account/context";
import type { Order } from "@/features/orders/queries";
import { formatDate, formatDateTime } from "@/lib/format";
import { getMailer } from "@/lib/mail";
import type { LetterKind } from "./letters";

export type ShopMail = {
  orderId: string;
  returnId: string | null;
  /** False without a mail provider. Then the person's own mail program is the way. */
  canSend: boolean;
  sample: boolean;
  shop: string;
  to: string;
  /** Where we read the address, or null when the person has to look it up. */
  source: { url: string; date: string } | null;
  website: string | null;
  replyTo: string;
  last: { to: string; at: string; clear: boolean } | null;
};

/** Which address fits this message, and what already went out. */
export async function loadShopMail(
  account: Account,
  order: Order,
  kind: LetterKind,
  returnId: string | null = null,
): Promise<ShopMail> {
  const { db } = account;
  // A person's own copy of a known shop has the same name.
  const name = order.retailer.name.replace(/[\\%_]/g, "\\$&");
  let past = db.from("shop_messages").select("recipient, status, created_at").eq("order_id", order.id).eq("kind", kind);
  past = returnId ? past.eq("return_id", returnId) : past.is("return_id", null);
  const [shop, sent, used] = await Promise.all([
    db
      .from("retailers")
      .select("contact_email, withdrawal_email, contact_url, contact_checked_on")
      .is("user_id", null)
      .ilike("name", name)
      .maybeSingle(),
    past.neq("status", "failed").order("created_at", { ascending: false }).limit(1).maybeSingle(),
    db
      .from("shop_messages")
      .select("recipient, order:orders!inner (retailer_id)")
      .eq("order.retailer_id", order.retailer.id)
      .eq("status", "sent")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  const failed = shop.error ?? sent.error ?? used.error;
  if (failed) throw new Error(`Could not load the address of the shop (${failed.code}).`);
  const known = kind === "withdrawal" ? shop.data?.withdrawal_email : shop.data?.contact_email;
  return {
    orderId: order.id,
    returnId,
    canSend: getMailer() !== null,
    sample: order.isSample,
    shop: order.retailer.name,
    to: known ?? used.data?.recipient ?? "",
    source:
      known && shop.data?.contact_url && shop.data.contact_checked_on
        ? { url: shop.data.contact_url, date: formatDate(shop.data.contact_checked_on, account.locale) }
        : null,
    website: order.retailer.website,
    replyTo: account.email,
    last: sent.data && {
      to: sent.data.recipient,
      at: formatDateTime(sent.data.created_at, account.timezone, account.locale),
      clear: sent.data.status === "sent",
    },
  };
}
