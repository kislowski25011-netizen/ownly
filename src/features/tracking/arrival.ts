import { todayIn, type IsoDate } from "@/lib/dates";

/** Section 475 BGB and Art. 18 of the directive: without another date, the shop has 30 days to deliver. */
export const DELIVERY_DAYS = 30;

type Parcels = { status: string; shipments: { status: string }[] };

/** Every parcel is delivered but the order is not: time to ask whether that was all. */
export const allArrived = (order: Parcels) =>
  (order.status === "ordered" || order.status === "shipped") &&
  order.shipments.length > 0 &&
  order.shipments.every((s) => s.status === "delivered");

/** The day the last parcel was handed over, in the person's own time zone. Null without a delivery event. */
export function arrivalDay(events: { status: string; at: string }[], timezone: string): IsoDate | null {
  const last = events
    .filter((e) => e.status === "delivered")
    .map((e) => e.at)
    .sort((a, b) => Date.parse(a) - Date.parse(b))
    .at(-1);
  return last ? todayIn(timezone, new Date(last)) : null;
}
