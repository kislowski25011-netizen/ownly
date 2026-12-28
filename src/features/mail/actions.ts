"use server";

import { revalidatePath } from "next/cache";
import { getAccount } from "@/features/account/context";
import { markDelivered, saveOrder } from "@/features/orders/actions";
import { toInput } from "@/features/orders/form-state";
import { listCategories } from "@/features/orders/queries";
import type { Message } from "@/i18n/translate";
import { databaseError, done, fail, type ActionResult } from "@/lib/action-result";
import { requireUser } from "@/lib/supabase/server";
import { uuid } from "@/lib/validation";
import { mailSetup } from "./address";
import { formFromMail } from "./form";
import { getWaitingMail } from "./queries";

const GONE = "This email was already dealt with." as const;

/** Creates the address, or replaces it. From then on the old one takes nothing any more. */
export async function createMailAddress(): Promise<ActionResult> {
  const { db } = await requireUser();
  if (!mailSetup()) return fail("Receiving emails is not set up yet.");
  const { error } = await db.rpc("set_mail_address", { p_on: true });
  if (error) return databaseError(error, "The address could not be created. Try again.");
  revalidatePath("/", "layout");
  return done(undefined);
}

export async function removeMailAddress(): Promise<ActionResult> {
  const { db } = await requireUser();
  const { error } = await db.rpc("set_mail_address", { p_on: false });
  if (error) return databaseError(error, "The address could not be removed. Try again.");
  revalidatePath("/", "layout");
  return done(undefined);
}

export async function ignoreMail(id: string): Promise<ActionResult> {
  const { db } = await requireUser();
  if (!uuid.safeParse(id).success) return fail(GONE);
  const { error } = await db.from("mail_finds").delete().eq("id", id);
  if (error) return databaseError(error, "The email could not be removed. Try again.");
  revalidatePath("/", "layout");
  return done(undefined);
}

/** Does what the row offers. Only the id comes from the browser, the facts are read from the database again. */
export async function acceptMail(id: string): Promise<ActionResult<{ orderId: string; warnings: Message[] }>> {
  const account = await getAccount();
  const mail = await getWaitingMail(account, id);
  if (!mail) return fail(GONE);
  const { details, order, step } = mail;

  if (step === "save") {
    const categories = await listCategories(account);
    const form = formFromMail(mail, { categories, currency: account.currency, today: account.today });
    // The id of the row makes a repeated press find the order of the first one.
    const saved = await saveOrder(toInput(form, { askBusiness: false, requestId: mail.id, mailId: mail.id }));
    return saved.ok ? done({ orderId: saved.data.id, warnings: saved.data.warnings }) : saved;
  }
  if (!order) return fail(GONE);

  const warnings: Message[] = [];
  if (step === "delivered") {
    const result = await markDelivered(order.id, details.day!);
    if (!result.ok) return result;
  } else if (step === "cancelled") {
    const { error } = await account.db.from("orders").update({ status: "cancelled" }).eq("id", order.id);
    if (error) return databaseError(error, "The order could not be updated. Try again.");
  } else if (step === "parcel") {
    if (details.trackingNumber) {
      const { error } = await account.db.from("shipments").insert({
        order_id: order.id,
        carrier: details.carrier ?? "other",
        tracking_number: details.trackingNumber,
        status: order.status === "delivered" ? "delivered" : "in_transit",
      });
      // The number may have been typed in already. Then there is nothing left to do.
      if (error && error.code !== "23505") warnings.push("The tracking number could not be saved.");
    }
    const { error } = await account.db
      .from("orders")
      .update({ status: "shipped" })
      .eq("id", order.id)
      .eq("status", "ordered");
    if (error) return databaseError(error, "The order could not be updated. Try again.");
  }
  await account.db.from("mail_finds").delete().eq("id", mail.id);
  revalidatePath("/", "layout");
  return done({ orderId: order.id, warnings });
}
