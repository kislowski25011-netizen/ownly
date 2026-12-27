"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { addDays } from "@/lib/dates";
import { databaseError, done, fail, invalid, type ActionResult } from "@/lib/action-result";
import { requireUser } from "@/lib/supabase/server";
import { minor, optionalText, uuid } from "@/lib/validation";
import { RETURN_STATUSES } from "./lifecycle";

/** A step that happened. One day of tolerance, because the server does not know where the person is. */
const pastDay = z.iso
  .date("Enter a valid date.")
  .refine((d) => d <= addDays(new Date().toISOString().slice(0, 10), 1), "This day has not happened yet.");

const createInput = z.object({
  orderId: uuid,
  items: z
    .array(z.object({ orderItemId: uuid, quantity: z.number().int().min(1).max(999) }))
    .min(1, "Choose at least one product."),
  expectedMinor: minor,
  reason: optionalText(300),
  notes: optionalText(4000),
});

export async function createReturn(input: z.input<typeof createInput>): Promise<ActionResult<{ id: string }>> {
  const { db } = await requireUser();
  const parsed = createInput.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const r = parsed.data;
  const { data, error } = await db.rpc("create_return", {
    p_order_id: r.orderId,
    p_items: r.items.map((i) => ({ order_item_id: i.orderItemId, quantity: i.quantity })),
    p_expected_minor: r.expectedMinor,
    p_reason: r.reason ?? undefined,
    p_notes: r.notes ?? undefined,
  });
  if (error) return databaseError(error, "The return could not be created. Try again.");
  revalidatePath("/", "layout");
  return done({ id: data });
}

const advanceInput = z.object({
  id: uuid,
  status: z.enum(RETURN_STATUSES),
  on: pastDay,
  carrier: optionalText(40),
  trackingNumber: optionalText(60),
});

export async function advanceReturn(input: z.input<typeof advanceInput>): Promise<ActionResult> {
  const { db } = await requireUser();
  const parsed = advanceInput.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const r = parsed.data;
  const { error } = await db.rpc("advance_return", {
    p_id: r.id,
    p_status: r.status,
    p_on: r.on,
    p_carrier: r.carrier ?? undefined,
    p_tracking_number: r.trackingNumber ?? undefined,
  });
  if (error)
    return error.code === "23514"
      ? fail("Check the tracking number: it needs 4 to 60 characters.")
      : databaseError(error, "The return could not be updated. Try again.");
  revalidatePath("/", "layout");
  return done(undefined);
}

/** What has arrived in total so far. The rest stays open or the person accepts the lower amount. Also corrects a mistake. */
export async function recordRefund(input: {
  id: string;
  receivedMinor: number;
  on: string;
  restOpen: boolean;
}): Promise<ActionResult> {
  const { db } = await requireUser();
  const parsed = z.object({ id: uuid, receivedMinor: minor, on: pastDay, restOpen: z.boolean() }).safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const r = parsed.data;
  const { error } = await db.rpc("record_refund", {
    p_return_id: r.id,
    p_received_minor: r.receivedMinor,
    p_on: r.on,
    p_rest_open: r.restOpen,
  });
  if (error) return databaseError(error, "The return could not be updated. Try again.");
  revalidatePath("/", "layout");
  return done(undefined);
}

/** The person told the shop something: that they withdraw, or that the money is missing. We never send anything. */
export async function rememberMessage(id: string, about: "withdrawal" | "money", on: string): Promise<ActionResult> {
  const { db } = await requireUser();
  const parsed = z
    .object({ id: uuid, about: z.enum(["withdrawal", "money"]), on: pastDay })
    .safeParse({ id, about, on });
  if (!parsed.success) return invalid(parsed.error);
  const { data, error } = await db
    .from("returns")
    .update(parsed.data.about === "withdrawal" ? { declared_on: on } : { asked_on: on })
    .eq("id", id)
    .select("id");
  if (error) return databaseError(error, "The return could not be updated. Try again.");
  if (!data.length) return fail("This record no longer exists.");
  revalidatePath("/", "layout");
  return done(undefined);
}

export async function updateReturnNotes(id: string, notes: string): Promise<ActionResult> {
  const { db } = await requireUser();
  const parsed = z.object({ id: uuid, notes: optionalText(4000) }).safeParse({ id, notes });
  if (!parsed.success) return invalid(parsed.error);
  const { data, error } = await db.from("returns").update({ notes: parsed.data.notes }).eq("id", id).select("id");
  if (error) return databaseError(error, "The note could not be saved. Try again.");
  if (!data.length) return fail("This record no longer exists.");
  revalidatePath(`/returns/${id}`);
  return done(undefined);
}

export async function deleteReturn(id: string): Promise<ActionResult> {
  const { db } = await requireUser();
  if (!uuid.safeParse(id).success) return fail("This record no longer exists.");
  const { error, count } = await db.from("returns").delete({ count: "exact" }).eq("id", id);
  if (error) return databaseError(error, "The return could not be deleted. Try again.");
  if (!count) return fail("This record no longer exists.");
  revalidatePath("/", "layout");
  return done(undefined);
}
