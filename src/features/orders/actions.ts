"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { Message } from "@/i18n/translate";
import { databaseError, done, fail, invalid, type ActionResult } from "@/lib/action-result";
import { requireUser } from "@/lib/supabase/server";
import { uuid } from "@/lib/validation";
import { normalizeTrackingNumber } from "@/features/tracking/carriers";
import { settleMail } from "@/features/mail/files";
import { photosOf, removeLostPhotos } from "./photos";
import { orderInput, type OrderInput } from "./schema";

export async function saveOrder(
  input: OrderInput,
  id?: string,
): Promise<ActionResult<{ id: string; warnings: Message[] }>> {
  const { user, db } = await requireUser();
  const parsed = orderInput.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  if (id !== undefined && !uuid.safeParse(id).success) return fail("This record no longer exists.");
  const o = parsed.data;

  // The answer to the first try may have been lost, and the person may have corrected something before trying again.
  let earlier: { id: string; created_at: string; updated_at: string } | null = null;
  if (!id && o.requestId) {
    const { data, error } = await db
      .from("orders")
      .select("id, created_at, updated_at")
      .eq("user_id", user.id)
      .eq("request_id", o.requestId)
      .maybeSingle();
    if (error) return databaseError(error, "The order could not be saved. Try again.");
    earlier = data;
    if (earlier && earlier.created_at !== earlier.updated_at)
      return done({
        id: earlier.id,
        warnings: ["This order was already saved and changed since. Check that it is right."],
      });
  }

  const photos = id ? await photosOf(db, [id]) : [];
  const { data: orderId, error } = await db.rpc("save_order", {
    p_order: {
      retailer_name: o.retailerName,
      order_number: o.orderNumber,
      status: o.status,
      ordered_on: o.orderedOn,
      ordered_on_known: o.orderedOnKnown,
      delivered_on: o.deliveredOn,
      currency: o.currency,
      shipping_minor: o.shippingMinor,
      discount_minor: o.discountMinor,
      total_minor: o.totalMinor,
      return_deadline: o.returnDeadline,
      notes: o.notes,
      bought_from_business: o.fromBusiness ?? null,
      source: o.mailId ? "email" : o.documentId || o.fromFile ? "document" : "manual",
      request_id: o.requestId ?? null,
      updated_at: id ? (o.seenUpdatedAt ?? null) : (earlier?.updated_at ?? null),
    },
    p_items: o.items.map((i) => ({
      id: i.id ?? null,
      name: i.name,
      quantity: i.quantity,
      unit_price_minor: i.unitPriceMinor ?? 0,
      price_known: i.unitPriceMinor !== null,
      category_id: i.categoryId,
    })),
    p_id: id ?? earlier?.id,
  });
  if (error) return databaseError(error, "The order could not be saved. Try again.");

  await removeLostPhotos(db, photos);

  // The order itself is safe at this point. Problems with extras are reported without losing it.
  const warnings: Message[] = [];
  const number = o.tracking ? normalizeTrackingNumber(o.tracking.number) : "";
  if (o.tracking && number) {
    const { error: shipmentError } = await db.from("shipments").insert({
      order_id: orderId,
      carrier: o.tracking.carrier,
      tracking_number: number,
      status: o.status === "delivered" ? "delivered" : "in_transit",
    });
    if (shipmentError?.code === "23505") {
      const { data: own } = await db
        .from("shipments")
        .select("id")
        .eq("order_id", orderId)
        .eq("tracking_number", number)
        .limit(1);
      if (!own?.length) warnings.push("This tracking number is already saved on another order.");
    } else if (shipmentError) warnings.push("The tracking number could not be saved.");
  }
  if (o.documentId) {
    const { error: documentError } = await db
      .from("documents")
      .update({ order_id: orderId, extraction_status: "confirmed" })
      .eq("id", o.documentId);
    if (documentError) warnings.push("The document could not be linked.");
  }
  // What was kept of the email has served its purpose. If this fails, the row stays and offers to look at the order.
  if (o.mailId && !(await settleMail(db, user.id, o.mailId, orderId)))
    warnings.push("A PDF could not be saved. It is still waiting under your emails.");
  revalidatePath("/", "layout");
  return done({ id: orderId, warnings });
}

export async function deleteOrder(id: string): Promise<ActionResult> {
  const { db } = await requireUser();
  if (!uuid.safeParse(id).success) return fail("This record no longer exists.");
  const photos = await photosOf(db, [id]);
  const { error, count } = await db.from("orders").delete({ count: "exact" }).eq("id", id);
  if (error) return databaseError(error, "The order could not be deleted. Try again.");
  if (!count) return fail("This record no longer exists.");
  await removeLostPhotos(db, photos);
  revalidatePath("/", "layout");
  return done(undefined);
}

export async function markDelivered(id: string, on: string): Promise<ActionResult> {
  const { db } = await requireUser();
  const parsed = z.object({ id: uuid, on: z.iso.date() }).safeParse({ id, on });
  if (!parsed.success) return invalid(parsed.error);
  const { data, error } = await db
    .from("orders")
    .update({ status: "delivered", delivered_on: on })
    .eq("id", id)
    .select("id");
  if (error)
    return error.code === "23514"
      ? fail("Delivery cannot be before the order date.")
      : databaseError(error, "The order could not be updated. Try again.");
  if (!data.length) return fail("This record no longer exists.");
  // Parcels already reported by the carrier keep the carrier's status.
  await db.from("shipments").update({ status: "delivered" }).eq("order_id", id).eq("status_source", "user");
  revalidatePath("/", "layout");
  return done(undefined);
}

const shopInput = z.object({
  id: uuid,
  website: z
    .string()
    .trim()
    .max(200)
    .transform((v) =>
      v
        .replace(/^https?:\/\//i, "")
        .replace(/\/+$/, "")
        .toLowerCase(),
    )
    .refine(
      (v) => v === "" || /^[a-z0-9-]+(\.[a-z0-9-]+)+(\/[^\s"'<>\\]*)?$/.test(v),
      "Enter an address like shop.de.",
    ),
  days: z.number().int().min(0).max(730, "Enter up to 730 days.").nullable(),
  basis: z.enum(["delivery", "dispatch", "order"]),
});

/** Saves the user's own version of a shop. Their other orders from it follow the same rule. */
export async function saveShop(input: z.input<typeof shopInput>): Promise<ActionResult> {
  const { db } = await requireUser();
  const parsed = shopInput.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const s = parsed.data;
  const { error } = await db.rpc("save_retailer", {
    p_id: s.id,
    p_website: s.website,
    // The generated type leaves out that an empty period is allowed.
    p_days: s.days as number,
    p_basis: s.basis,
  });
  if (error) return databaseError(error, "The shop could not be saved. Try again.");
  revalidatePath("/", "layout");
  return done(undefined);
}

const warrantyInput = z
  .object({
    orderId: uuid,
    itemId: z.union([z.literal(""), uuid]).transform((v) => v || null),
    kind: z.enum(["statutory", "manufacturer", "retailer", "custom"]),
    provider: z
      .string()
      .trim()
      .max(120)
      .transform((v) => v || null),
    startsOn: z.iso.date("Enter a valid date."),
    endsOn: z.iso.date("Enter a valid date."),
  })
  .refine((w) => w.endsOn >= w.startsOn, { path: ["endsOn"], message: "The end must be after the start." });

export async function addWarranty(input: z.input<typeof warrantyInput>): Promise<ActionResult> {
  const { db } = await requireUser();
  const parsed = warrantyInput.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const w = parsed.data;
  const { error } = await db.from("warranties").insert({
    order_id: w.orderId,
    order_item_id: w.itemId,
    kind: w.kind,
    provider: w.provider,
    starts_on: w.startsOn,
    ends_on: w.endsOn,
  });
  if (error) return databaseError(error, "The warranty could not be saved. Try again.");
  revalidatePath("/", "layout");
  return done(undefined);
}

export async function deleteWarranty(id: string): Promise<ActionResult> {
  const { db } = await requireUser();
  if (!uuid.safeParse(id).success) return fail("This record no longer exists.");
  const { error, count } = await db.from("warranties").delete({ count: "exact" }).eq("id", id);
  if (error) return databaseError(error, "The warranty could not be removed. Try again.");
  if (!count) return fail("This record no longer exists.");
  revalidatePath("/", "layout");
  return done(undefined);
}
