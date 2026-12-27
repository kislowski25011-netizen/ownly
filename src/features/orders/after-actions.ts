"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { databaseError, done, fail, invalid, type ActionResult } from "@/lib/action-result";
import { todayIn } from "@/lib/dates";
import { requireUser } from "@/lib/supabase/server";
import { minor, optionalText, pastDay, uuid } from "@/lib/validation";

/** What people decide about an order after it arrived. Saving the order itself is in actions.ts. */
async function change(id: string, values: { kept_on: string | null } | { bought_from_business: boolean }) {
  const { db } = await requireUser();
  if (!uuid.safeParse(id).success) return fail("This record no longer exists.");
  const { data, error } = await db.from("orders").update(values).eq("id", id).select("id");
  if (error) return databaseError(error, "The order could not be updated. Try again.");
  if (!data.length) return fail("This record no longer exists.");
  revalidatePath("/", "layout");
  return done(undefined);
}

/** "I'm keeping it" ends every reminder about the return window. It can be undone. */
export async function keepOrder(id: string, keep: boolean): Promise<ActionResult> {
  return change(id, { kept_on: keep === true ? todayIn("Europe/Berlin") : null });
}

/** Asked only where private people sell as well: the right of withdrawal exists only against a business. */
export async function setSeller(id: string, business: boolean): Promise<ActionResult> {
  return change(id, { bought_from_business: business === true });
}

const creditInput = z.object({
  orderId: uuid,
  amountMinor: minor.min(1, "Enter an amount."),
  on: pastDay,
  note: optionalText(300),
  /** Made once per form, so saving again after a lost answer does not count twice. */
  requestId: uuid,
});

/** Money that came back without sending anything back. It lowers the spending of the month of the purchase. */
export async function addCredit(input: z.input<typeof creditInput>): Promise<ActionResult> {
  const { db } = await requireUser();
  const parsed = creditInput.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const c = parsed.data;
  const { error } = await db.rpc("add_credit", {
    p_order_id: c.orderId,
    p_amount_minor: c.amountMinor,
    p_on: c.on,
    p_note: c.note ?? undefined,
    p_request_id: c.requestId,
  });
  if (error) return databaseError(error, "The amount could not be saved. Try again.");
  revalidatePath("/", "layout");
  return done(undefined);
}

/** Only credits. The money of a return is changed on the return. */
export async function removeCredit(id: string): Promise<ActionResult> {
  const { db } = await requireUser();
  if (!uuid.safeParse(id).success) return fail("This record no longer exists.");
  const { error, count } = await db.from("refunds").delete({ count: "exact" }).eq("id", id).is("return_id", null);
  if (error) return databaseError(error, "The amount could not be removed. Try again.");
  if (!count) return fail("This record no longer exists.");
  revalidatePath("/", "layout");
  return done(undefined);
}
