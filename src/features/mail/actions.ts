"use server";

import { revalidatePath } from "next/cache";
import { getAccount, type Account } from "@/features/account/context";
import { markDelivered, saveOrder } from "@/features/orders/actions";
import { toInput } from "@/features/orders/form-state";
import { listCategories } from "@/features/orders/queries";
import { createReturn, recordRefund } from "@/features/returns/actions";
import type { Message } from "@/i18n/translate";
import { databaseError, done, fail, type ActionResult } from "@/lib/action-result";
import { requireUser } from "@/lib/supabase/server";
import { mailSetup } from "./address";
import { changesFor, moneyBack, type MailOrder } from "./bundle";
import { settleMail } from "./files";
import { formFromMail } from "./form";
import { getWaitingMail, listWaitingMails, reloadOrder, type WaitingMail } from "./queries";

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

/** Removes everything that waits about one order, files included. */
export async function ignoreMail(id: string): Promise<ActionResult> {
  const account = await getAccount();
  const entry = await getWaitingMail(account, id);
  if (!entry) return fail(GONE);
  const { error } = await account.db
    .from("mail_finds")
    .delete()
    .in(
      "id",
      entry.mails.map((m) => m.id),
    );
  if (error) return databaseError(error, "The email could not be removed. Try again.");
  revalidatePath("/", "layout");
  return done(undefined);
}

type Accepted = { orderId: string; warnings: Message[] };

async function recordMoney(account: Account, entry: WaitingMail, order: MailOrder): Promise<ActionResult> {
  const money = moneyBack(entry, order);
  if (!money) return done(undefined);
  const { refund, sentBackOn } = entry.details;
  const created = money.returnId
    ? done({ id: money.returnId })
    : await createReturn({
        orderId: order.id,
        items: Object.entries(money.pieces).map(([orderItemId, quantity]) => ({ orderItemId, quantity })),
        expectedMinor: money.expected,
        reason: "",
        notes: "",
      });
  if (!created.ok) return created;
  const { id } = created.data;
  if (!order.returns.length || order.returns[0]!.status === "initiated") {
    const { error } = await account.db.rpc("advance_return", {
      p_id: id,
      p_status: "shipped",
      // The generated type leaves out that the day may be unknown. Then it stays empty.
      p_on: sentBackOn as string,
    });
    if (error) return databaseError(error, "The return could not be updated. Try again.");
  }
  if (refund === null) return done(undefined);
  return recordRefund({ id, receivedMinor: refund, on: entry.refundedOn ?? account.today, restOpen: false });
}

/** Does what the entry offers. Only the id comes from the browser, the facts are read from the database again. */
async function accept(account: Account, entry: WaitingMail): Promise<ActionResult<Accepted>> {
  const { details, step } = entry;
  const warnings: Message[] = [];
  let order = entry.order;

  if (step === "save") {
    const categories = await listCategories(account);
    const form = formFromMail(entry, { categories, currency: account.currency, today: account.today });
    // The id of the first mail makes a repeated press find the order of the first one.
    const saved = await saveOrder(toInput(form, { askBusiness: false, requestId: entry.id, mailId: entry.id }));
    if (!saved.ok) return saved;
    warnings.push(...saved.data.warnings);
    order = await reloadOrder(account, entry);
    if (!order) return done({ orderId: saved.data.id, warnings });
  }
  if (!order || (step !== "save" && step !== "update")) return fail(GONE);

  const changes = changesFor(entry, order);
  if (changes.parcel) {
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
  if (changes.cancelled) {
    const { error } = await account.db.from("orders").update({ status: "cancelled" }).eq("id", order.id);
    if (error) return databaseError(error, "The order could not be updated. Try again.");
  } else if (changes.delivered) {
    const result = await markDelivered(order.id, entry.deliveredOn!);
    if (!result.ok) return result;
  }
  const money = await recordMoney(account, entry, order);
  if (!money.ok) return money;

  // One after the other: each file is checked against the room that is left.
  for (const mail of entry.mails)
    if (!(await settleMail(account.db, account.userId, mail.id, order.id)))
      warnings.push("A PDF could not be saved. It is still waiting under your emails.");
  return done({ orderId: order.id, warnings: [...new Set(warnings)] });
}

export async function acceptMail(id: string): Promise<ActionResult<Accepted>> {
  const account = await getAccount();
  const entry = await getWaitingMail(account, id);
  if (!entry) return fail(GONE);
  const result = await accept(account, entry);
  revalidatePath("/", "layout");
  return result;
}

/** Everything that needs no question. What does not work stays in the list, so nothing gets lost. */
export async function acceptAllMails(): Promise<ActionResult<{ accepted: number; left: number }>> {
  const account = await getAccount();
  const entries = (await listWaitingMails(account)).filter((e) => e.step === "save" || e.step === "update");
  let accepted = 0;
  for (const entry of entries) {
    const result = await accept(account, entry);
    if (result.ok && result.data.warnings.length === 0) accepted++;
  }
  revalidatePath("/", "layout");
  return done({ accepted, left: entries.length - accepted });
}
