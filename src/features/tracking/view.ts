import "server-only";
import type { Account } from "@/features/account/context";
import type { Order } from "@/features/orders/queries";
import { formatDateTime, formatDay } from "@/lib/format";
import { SHIPMENT_LABELS } from "./carriers";
import type { ParcelView } from "./components/parcel";
import { getTrackingProvider } from "./provider";

export const toParcelView = (s: Order["shipments"][number], order: Order, account: Account): ParcelView => ({
  id: s.id,
  carrier: s.carrier,
  trackingNumber: s.trackingNumber,
  status: s.status,
  statusSource: s.statusSource,
  isSample: order.isSample,
  estimated: s.estimatedOn ? formatDay(s.estimatedOn, account.locale, account.today) : null,
  synced: s.syncedAt ? formatDateTime(s.syncedAt, account.timezone, account.locale) : null,
  events: s.events.map((e) => ({
    id: e.id,
    text: [e.description ?? account.t(SHIPMENT_LABELS[e.status]), e.location].filter(Boolean).join(", "),
    at: formatDateTime(e.at, account.timezone, account.locale),
    source: e.source,
  })),
  live: getTrackingProvider(s.carrier) !== null,
});
