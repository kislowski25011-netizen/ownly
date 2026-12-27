"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAccount } from "@/features/account/context";
import { getOrder } from "@/features/orders/queries";
import { databaseError, done, fail, invalid, type ActionResult } from "@/lib/action-result";
import { getMailer, isUnclear, mailErrorCode } from "@/lib/mail";
import { optionalDate, optionalText, uuid } from "@/lib/validation";
import { orderLetter, returnLetter } from "./letter-facts";
import { signature, writeLetter } from "./letters";
import { getReturn } from "./queries";

const input = z.object({
  orderId: uuid,
  returnId: uuid.nullable(),
  kind: z.enum(["withdrawal", "refund", "reminder", "missing", "defect", "short"]),
  language: z.enum(["de", "en"]),
  to: z.string().trim().max(200).pipe(z.email("Enter the shop's email address.")),
  name: z.string().trim().min(2, "Enter your name, so the shop knows who is writing.").max(120),
  address: optionalText(200),
  replyBy: optionalDate,
  defect: optionalText(500),
  noticedOn: optionalDate,
  remedy: z.enum(["repair", "replacement"]),
  product: z.number().int().min(0).max(999),
});

/**
 * Sends one of our letters to the shop, because the person pressed the button. The letter is written again here from their
 * own records: the browser only says which one and what they typed into the few fields.
 */
export async function sendLetter(raw: z.input<typeof input>): Promise<ActionResult> {
  const account = await getAccount();
  const { db, userId, today } = account;
  const parsed = input.safeParse(raw);
  if (!parsed.success) return invalid(parsed.error);
  const { orderId, returnId, kind, language, to, product, ...typed } = parsed.data;

  const mailer = getMailer();
  if (!mailer) return fail("Sending is not set up yet. Open the message in your email program.");
  const [order, record, { data: auth }] = await Promise.all([
    getOrder(account, orderId),
    returnId ? getReturn(account, returnId) : null,
    db.auth.getUser(),
  ]);
  if (!order || (returnId && record?.order.id !== orderId)) return fail("This record no longer exists.");
  // The answer goes to this address, so it has to be theirs.
  if (!auth.user?.email || !auth.user.email_confirmed_at) return fail("Confirm your own email address first.");

  const draft = record
    ? returnLetter(record, order, account)
    : kind === "defect" || kind === "missing"
      ? orderLetter(order, account, kind)
      : null;
  if (draft?.kind !== kind) return fail("Something has changed in the meantime. Reload the page.");
  if (kind === "defect" && (!typed.defect || !draft.facts.products[product]))
    return fail("Write what is broken. The message to the shop then appears here.");
  const letter = writeLetter(kind, language, {
    ...draft.facts,
    ...typed,
    replyBy: typed.replyBy ?? draft.facts.replyBy,
    ...(kind === "defect" && { products: [draft.facts.products[product]!] }),
  });

  const { data: id, error } = await db.rpc("start_shop_message", {
    p_order_id: orderId,
    p_return_id: returnId as string,
    p_kind: kind,
    p_recipient: to,
  });
  if (error) return databaseError(error, "The email was not sent. Try again.");
  try {
    await mailer.sendFor({
      to,
      name: typed.name.replace(/\s+/g, " "),
      from: auth.user.email,
      subject: letter.subject,
      text: letter.body + signature(language, typed.name, auth.user.email),
    });
  } catch (cause) {
    console.error("shop message not sent", { code: mailErrorCode(cause) });
    if (isUnclear(cause)) return fail("It is not clear whether the email went out. Look for the copy in your mailbox.");
    await db.rpc("finish_shop_message", { p_id: id, p_sent: false });
    return fail("The email was not sent. Check the address or use your email program.");
  }
  // From here on it is out. A problem with the note about it must not look like a failed email.
  const notes = await Promise.all([
    db.rpc("finish_shop_message", { p_id: id, p_sent: true }),
    returnId
      ? db
          .from("returns")
          .update(kind === "withdrawal" ? { declared_on: today } : { asked_on: today })
          .eq("id", returnId)
          .eq("user_id", userId)
      : null,
  ]);
  for (const note of notes) if (note?.error) console.error("shop message not noted", { code: note.error.code });
  revalidatePath("/", "layout");
  return done(undefined);
}
