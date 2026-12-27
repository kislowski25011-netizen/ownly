"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { databaseError, done, fail, invalid, type ActionResult } from "@/lib/action-result";
import { requireUser } from "@/lib/supabase/server";
import { optionalDate, uuid } from "@/lib/validation";
import { arrivalDay } from "./arrival";
import { isCarrierId, normalizeTrackingNumber, SHIPMENT_STATUSES } from "./carriers";
import { getTrackingProvider } from "./provider";

const addInput = z.object({
  orderId: uuid,
  carrier: z.string().refine(isCarrierId, "Choose a carrier."),
  number: z
    .string()
    .transform(normalizeTrackingNumber)
    .pipe(z.string().regex(/^[A-Z0-9]{4,60}$/, "Check the tracking number.")),
  estimatedOn: optionalDate,
});

export async function addShipment(input: z.input<typeof addInput>): Promise<ActionResult> {
  const { db } = await requireUser();
  const parsed = addInput.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const s = parsed.data;
  const { error } = await db.from("shipments").insert({
    order_id: s.orderId,
    carrier: s.carrier,
    tracking_number: s.number,
    estimated_delivery_on: s.estimatedOn,
    status: "in_transit",
  });
  if (error)
    return error.code === "23505"
      ? fail("This tracking number is already saved.")
      : databaseError(error, "The parcel could not be added. Try again.");
  await db.from("orders").update({ status: "shipped" }).eq("id", s.orderId).eq("status", "ordered");
  revalidatePath("/", "layout");
  return done(undefined);
}

export async function setShipmentStatus(id: string, status: string): Promise<ActionResult> {
  const { db } = await requireUser();
  const parsed = z.object({ id: uuid, status: z.enum(SHIPMENT_STATUSES) }).safeParse({ id, status });
  if (!parsed.success) return invalid(parsed.error);
  const { data, error } = await db
    .from("shipments")
    .update({ status: parsed.data.status, status_source: "user" })
    .eq("id", id)
    .select("id")
    .maybeSingle();
  if (error) return databaseError(error, "The status could not be saved. Try again.");
  if (!data) return fail("This record no longer exists.");
  await db
    .from("shipment_events")
    .insert({ shipment_id: id, status: parsed.data.status, occurred_at: new Date().toISOString(), source: "user" });
  revalidatePath("/", "layout");
  return done(undefined);
}

export async function deleteShipment(id: string): Promise<ActionResult> {
  const { db } = await requireUser();
  if (!uuid.safeParse(id).success) return fail("This record no longer exists.");
  const { error, count } = await db.from("shipments").delete({ count: "exact" }).eq("id", id);
  if (error) return databaseError(error, "The parcel could not be removed. Try again.");
  if (!count) return fail("This record no longer exists.");
  revalidatePath("/", "layout");
  return done(undefined);
}

const PROVIDER_ERRORS = {
  not_found: "{carrier} does not know this number yet. New parcels can take a day to appear.",
  rate_limited: "{carrier} is not accepting more requests right now. Try again later.",
  unavailable: "{carrier} did not answer. The last known status is unchanged.",
} as const;

/** Asks the carrier. Only available when a provider is configured for that carrier. */
export async function refreshShipment(id: string): Promise<ActionResult> {
  const { db } = await requireUser();
  if (!uuid.safeParse(id).success) return fail("This record no longer exists.");
  const { data: shipment } = await db
    .from("shipments")
    .select("order_id, carrier, tracking_number")
    .eq("id", id)
    .maybeSingle();
  if (!shipment?.tracking_number) return fail("This parcel has no tracking number.");
  const provider = getTrackingProvider(shipment.carrier);
  if (!provider) return fail("Live tracking is not set up for this carrier.");
  const { data: allowed } = await db.rpc("consume_rate_limit", { p_bucket: "tracking" });
  if (!allowed) return fail("You have refreshed a lot in the last hour. Try again later.");

  const result = await provider.track(shipment.tracking_number);
  if (!result.ok) {
    return fail(PROVIDER_ERRORS[result.reason], { values: { carrier: provider.name } });
  }
  const { error } = await db
    .from("shipments")
    .update({
      status: result.status,
      status_source: "carrier",
      last_synced_at: new Date().toISOString(),
      ...(result.estimatedOn ? { estimated_delivery_on: result.estimatedOn } : {}),
    })
    .eq("id", id);
  if (error) return databaseError(error, "The status could not be saved. Try again.");
  if (result.events.length) {
    await db.from("shipment_events").upsert(
      result.events.map((e) => ({
        shipment_id: id,
        status: e.status,
        description: e.description,
        location: e.location,
        occurred_at: e.occurredAt,
        source: "carrier",
      })),
      { onConflict: "shipment_id,occurred_at,status,source", ignoreDuplicates: true },
    );
  }
  if (result.status === "delivered") await completeOrder(db, shipment.order_id, result.events);
  revalidatePath("/", "layout");
  return done(undefined);
}

/**
 * The carrier says the last parcel is there, so the day counts without asking. A person's own entry is never changed,
 * and with another parcel still on its way the order stays open.
 */
async function completeOrder(
  db: Awaited<ReturnType<typeof requireUser>>["db"],
  orderId: string,
  events: { status: string; occurredAt: string }[],
) {
  const [parcels, profile] = await Promise.all([
    db.from("shipments").select("status").eq("order_id", orderId),
    db.from("profiles").select("timezone").single(),
  ]);
  if (parcels.error || profile.error || parcels.data.some((s) => s.status !== "delivered")) return;
  const day = arrivalDay(
    events.map((e) => ({ status: e.status, at: e.occurredAt })),
    profile.data.timezone,
  );
  // Without a delivery event there is no day to take over. The order page then asks for it.
  if (!day) return;
  await db
    .from("orders")
    .update({ status: "delivered", delivered_on: day })
    .eq("id", orderId)
    .in("status", ["ordered", "shipped"])
    .lte("ordered_on", day);
}
