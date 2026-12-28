import "server-only";
import { z } from "zod";
import type { ShipmentStatus } from "./carriers";

export type CarrierEvent = {
  /** One of ours, or the carrier's own code when we do not know it. */
  status: string;
  description: string | null;
  location: string | null;
  occurredAt: string;
};
export type TrackingResult =
  | { ok: true; status: ShipmentStatus; estimatedOn: string | null; events: CarrierEvent[] }
  | { ok: false; reason: "not_found" | "rate_limited" | "unavailable" };

/** One implementation per data source. The rest of the app only sees this interface. */
export interface TrackingProvider {
  readonly name: string;
  supports(carrier: string): boolean;
  track(trackingNumber: string): Promise<TrackingResult>;
}

const dhlResponse = z.object({
  shipments: z
    .array(
      z.object({
        status: z.object({ statusCode: z.string().optional() }).optional(),
        estimatedTimeOfDelivery: z.string().optional(),
        events: z
          .array(
            z.object({
              timestamp: z.string(),
              statusCode: z.string().optional(),
              description: z.string().optional(),
              status: z.string().optional(),
              location: z
                .object({ address: z.object({ addressLocality: z.string().optional() }).optional() })
                .optional(),
            }),
          )
          .default([]),
      }),
    )
    .min(1),
});

const DHL_STATUS: Record<string, ShipmentStatus> = {
  "pre-transit": "announced",
  transit: "in_transit",
  delivered: "delivered",
  failure: "problem",
};

/** DHL Shipment Tracking - Unified. Free quota: 250 calls a day, so results are cached on the shipment. */
export class DhlTrackingProvider implements TrackingProvider {
  readonly name = "DHL";
  constructor(
    private readonly apiKey: string,
    private readonly fetcher: typeof fetch = fetch,
  ) {}
  supports(carrier: string) {
    return carrier === "dhl";
  }
  async track(trackingNumber: string): Promise<TrackingResult> {
    try {
      const response = await this.fetcher(
        `https://api-eu.dhl.com/track/shipments?trackingNumber=${encodeURIComponent(trackingNumber)}`,
        {
          headers: { "DHL-API-Key": this.apiKey, Accept: "application/json" },
          signal: AbortSignal.timeout(8000),
          cache: "no-store",
        },
      );
      if (response.status === 404) return { ok: false, reason: "not_found" };
      if (response.status === 429) return { ok: false, reason: "rate_limited" };
      if (!response.ok) return { ok: false, reason: "unavailable" };
      const [shipment] = dhlResponse.parse(await response.json()).shipments;
      const status = DHL_STATUS[shipment.status?.statusCode ?? ""];
      if (!status) return { ok: false, reason: "unavailable" };
      return {
        ok: true,
        status,
        estimatedOn: shipment.estimatedTimeOfDelivery?.slice(0, 10) ?? null,
        events: shipment.events.flatMap((e) => {
          const time = new Date(e.timestamp);
          if (Number.isNaN(time.getTime())) return [];
          return [
            {
              status: DHL_STATUS[e.statusCode ?? ""] ?? (e.statusCode?.slice(0, 60) || "unknown"),
              description: (e.description ?? e.status ?? null)?.slice(0, 500) ?? null,
              location: e.location?.address?.addressLocality?.slice(0, 120) ?? null,
              occurredAt: time.toISOString(),
            },
          ];
        }),
      };
    } catch {
      return { ok: false, reason: "unavailable" };
    }
  }
}

export function getTrackingProvider(carrier: string): TrackingProvider | null {
  const providers: TrackingProvider[] = process.env.DHL_API_KEY
    ? [new DhlTrackingProvider(process.env.DHL_API_KEY)]
    : [];
  return providers.find((p) => p.supports(carrier)) ?? null;
}
