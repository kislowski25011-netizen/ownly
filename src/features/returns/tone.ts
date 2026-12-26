import type { Tone } from "@/features/orders/lifeline";
import type { ReturnStatus } from "./lifecycle";

export const returnTone = (status: ReturnStatus): Tone =>
  (
    ({
      initiated: "warning",
      shipped: "transit",
      received: "transit",
      refund_pending: "warning",
      refunded: "accent",
      rejected: "danger",
      closed: "neutral",
    }) as const
  )[status];
