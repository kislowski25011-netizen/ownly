import { STOPS } from "@/features/street/motion";
import { PLACES, type Place } from "@/features/street/places";
import { daysBetween, todayIn, type IsoDate } from "@/lib/dates";
import { arrivalDay } from "./arrival";
import type { ShipmentStatus } from "./carriers";

/** Ordered and not sent yet comes before everything a carrier knows. */
export type Stage = "ordered" | ShipmentStatus;

type Event = {
  id: string;
  status: string;
  description: string | null;
  location: string | null;
  at: string;
  source: "user" | "carrier";
};
type Facts = {
  status: string;
  orderedOn: IsoDate;
  orderedOnKnown: boolean;
  deliveredOn: IsoDate | null;
  shipment: {
    status: ShipmentStatus;
    statusSource: "user" | "carrier";
    estimatedOn: IsoDate | null;
    syncedAt: string | null;
    updatedAt: string;
    events: Event[];
  } | null;
};
export type Step =
  | { kind: "ordered" | "delivered"; id: string; day: IsoDate }
  | { kind: "status"; id: string; day: IsoDate; at: string; status: ShipmentStatus }
  | { kind: "event"; id: string; day: IsoDate; event: Event };

/** A status that nobody touched for longer than this is marked as old. */
export const STALE_DAYS = 3;

/** What is known about one delivery. Everything the page shows about it, and the place of the van, follows from here. */
export function readDelivery(
  { status, orderedOn, orderedOnKnown, deliveredOn, shipment }: Facts,
  { today, timezone }: { today: IsoDate; timezone: string },
) {
  const stage: Stage =
    status === "delivered" ? "delivered" : (shipment?.status ?? (status === "shipped" ? "in_transit" : "ordered"));
  const dayOf = (at: string) => todayIn(timezone, new Date(at));
  const events = [...(shipment?.events ?? [])].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const arrivedOn = stage === "delivered" ? (deliveredOn ?? arrivalDay(events, timezone)) : null;
  // Only an arrival is certain. A day that lies ahead is an expectation, whoever gave it.
  const date: { kind: "confirmed" | "estimated" | "none"; day: IsoDate | null } = arrivedOn
    ? { kind: "confirmed", day: arrivedOn }
    : stage !== "delivered" && shipment?.estimatedOn
      ? { kind: "estimated", day: shipment.estimatedOn }
      : { kind: "none", day: null };
  const lastAt = shipment ? (events.at(-1)?.at ?? shipment.syncedAt ?? shipment.updatedAt) : null;
  // The carrier may have confirmed an old status today.
  const checkedAt = [lastAt, shipment?.syncedAt ?? null]
    .filter((x) => x !== null)
    .sort((a, b) => Date.parse(a) - Date.parse(b))
    .at(-1);
  const steps: Step[] = events.map((event) => ({ kind: "event", id: event.id, day: dayOf(event.at), event }));
  if (orderedOnKnown) steps.unshift({ kind: "ordered", id: "ordered", day: orderedOn });
  // A status can be saved without an event, for example from the mail of a shop.
  if (shipment && stage !== "delivered" && lastAt && !events.some((e) => e.status === shipment.status))
    steps.push({ kind: "status", id: "status", day: dayOf(lastAt), at: lastAt, status: shipment.status });
  if (arrivedOn && !steps.some((s) => s.kind === "event" && s.event.status === "delivered" && s.day === arrivedOn))
    steps.push({ kind: "delivered", id: "delivered", day: arrivedOn });
  return {
    stage,
    date,
    lateDays: date.kind === "estimated" ? Math.max(0, daysBetween(date.day!, today)) : 0,
    lastAt,
    stale: stage !== "delivered" && checkedAt !== undefined && daysBetween(dayOf(checkedAt), today) > STALE_DAYS,
    /** Days from the order to the door. Only when both are known. */
    took: arrivedOn && orderedOnKnown ? Math.max(0, daysBetween(orderedOn, arrivedOn)) : null,
    /** Oldest first, the way it happened. */
    steps: steps.sort((a, b) => a.day.localeCompare(b.day) || rank(a) - rank(b)),
    /** The first day on which each station was reached, as far as it was written down. */
    reached: {
      ordered: orderedOnKnown ? orderedOn : null,
      in_transit: firstDay(steps, "in_transit"),
      out_for_delivery: firstDay(steps, "out_for_delivery"),
      ready_for_pickup: firstDay(steps, "ready_for_pickup"),
    },
  };
}
export type DeliveryFacts = ReturnType<typeof readDelivery>;

const rank = (s: Step) => (s.kind === "ordered" ? 0 : s.kind === "event" ? 1 : 2);
const firstDay = (steps: Step[], status: ShipmentStatus) =>
  steps.find((s) => s.kind === "event" && s.event.status === status)?.day ?? null;

/** Where the van stands for a status. It is a picture of the status, never of a real position. */
export const SCENES: Record<Stage, { stop: number; open?: boolean; parcel?: Place; warn?: boolean }> = {
  ordered: { stop: STOPS.warehouse },
  announced: { stop: STOPS.warehouse, open: true },
  in_transit: { stop: STOPS.road },
  problem: { stop: STOPS.road, warn: true },
  out_for_delivery: { stop: STOPS.town },
  delivered: { stop: STOPS.home, parcel: PLACES.doorstep },
  ready_for_pickup: { stop: STOPS.shop, parcel: PLACES.counter },
};
