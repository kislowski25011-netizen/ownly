import type { PlainMessage, Translate } from "@/i18n/translate";

export type CarrierId = "dhl" | "hermes" | "dpd" | "gls" | "ups" | "fedex" | "amazon" | "other";

type Carrier = { name: string; trackingUrl?: (number: string) => string };

/** Public tracking pages. Amazon has none: its parcels are only visible in the Amazon account. */
export const CARRIERS: Record<CarrierId, Carrier> = {
  dhl: {
    name: "DHL",
    trackingUrl: (n) => `https://www.dhl.de/de/privatkunden/pakete-empfangen/verfolgen.html?piececode=${n}`,
  },
  hermes: {
    name: "Hermes",
    trackingUrl: (n) => `https://www.myhermes.de/empfangen/sendungsverfolgung/sendungsinformation/#${n}`,
  },
  dpd: { name: "DPD", trackingUrl: (n) => `https://tracking.dpd.de/status/de_DE/parcel/${n}` },
  gls: { name: "GLS", trackingUrl: (n) => `https://gls-group.eu/DE/de/paketverfolgung?match=${n}` },
  ups: { name: "UPS", trackingUrl: (n) => `https://www.ups.com/track?tracknum=${n}` },
  fedex: { name: "FedEx", trackingUrl: (n) => `https://www.fedex.com/fedextrack/?trknbr=${n}` },
  amazon: { name: "Amazon Logistics" },
  other: { name: "Other carrier" },
};

export const isCarrierId = (value: string): value is CarrierId => value in CARRIERS;
export const carrierName = (id: string) => (isCarrierId(id) ? CARRIERS[id].name : id);
export const trackingUrl = (id: string, number: string | null) =>
  number && isCarrierId(id) ? (CARRIERS[id].trackingUrl?.(encodeURIComponent(number)) ?? null) : null;

export const normalizeTrackingNumber = (value: string) => value.replace(/[\s-]/g, "").toUpperCase();

/**
 * Suggests a carrier only when the format is distinctive. Many carriers share plain digit formats,
 * so anything ambiguous returns null and the user chooses.
 */
export function suggestCarrier(raw: string): CarrierId | null {
  const n = normalizeTrackingNumber(raw);
  if (/^1Z[0-9A-Z]{16}$/.test(n)) return "ups";
  if (/^(JJD\d{16,20}|0034\d{16})$/.test(n) || /^[A-Z]{2}\d{9}DE$/.test(n)) return "dhl";
  if (/^TB[ACDFMR]\d{12}$/.test(n) || /^DE\d{10}$/.test(n)) return "amazon";
  if (/^H\d{19}$/.test(n)) return "hermes";
  return null;
}

export const SHIPMENT_STATUSES = [
  "announced",
  "in_transit",
  "out_for_delivery",
  "ready_for_pickup",
  "delivered",
  "problem",
] as const;
export type ShipmentStatus = (typeof SHIPMENT_STATUSES)[number];
export const SHIPMENT_LABELS: Record<ShipmentStatus, PlainMessage> = {
  announced: "Announced",
  in_transit: "On the way",
  out_for_delivery: "Out for delivery",
  ready_for_pickup: "Ready for pickup",
  delivered: "Delivered",
  problem: "Problem",
};

const isShipmentStatus = (value: string): value is ShipmentStatus => value in SHIPMENT_LABELS;
/** An unknown status keeps its own name. It is never replaced by one that sounds right. */
export const eventText = (t: Translate, e: { status: string; description: string | null }) =>
  e.description ??
  (isShipmentStatus(e.status) ? t(SHIPMENT_LABELS[e.status]) : t("Unknown status: {status}", { status: e.status }));
